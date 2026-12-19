import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Chevron } from '../components/Icons';
import { useAppState, useStoreActions, type PostingKeyInfo } from '../data/store';
import { localDay, relativeDayName, shortDate } from '../lib/dates';
import { makePostingKey, savedPostingKey, savePostingKey, SHORTCUT_URL } from '../lib/postingKey';
import { SHORTCUT_TEST_MESSAGE } from '../lib/shortcutTestMessage';

interface Props {
  onBack: () => void;
}

/**
 * Set up the "Add to Brag Board" Shortcut, to post from the iPhone Share menu.
 * See docs/design/iphone-shortcut.md. The key is never shown: only copied.
 */
export function ShareMenuSetup({ onBack }: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  const { getPostingKey, setPostingKey } = useStoreActions();
  /** undefined while loading. */
  const [key, setKey] = useState<PostingKeyInfo | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'key' | 'test' | null>(null);
  const [resetting, setResetting] = useState<'confirm' | 'done' | null>(null);
  // A key is being saved: more taps would make a second key that races the first.
  const savingKey = useRef(false);

  // Checked when the page opens and whenever it comes back into view, so it
  // shows "Connected" after the person runs the test in the Shortcuts app.
  const load = useCallback(
    () =>
      getPostingKey().then((found) => {
        if (found.ok) setKey(found.postingKey);
        else setError(found.error);
      }),
    [getPostingKey],
  );
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'hidden') void load();
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [load]);

  /** Copies straight from the tap: iPhone refuses a copy that comes later. */
  async function copy(text: string, what: 'key' | 'test') {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setError(null);
    } catch {
      setCopied(null);
      setError('Couldn’t copy. Try again.');
    }
  }

  /** Saves a new key on the server, then on this phone. Resolves false if it failed. */
  async function saveNewKey(newKey: string): Promise<boolean> {
    if (savingKey.current) return false;
    savingKey.current = true;
    try {
      const saved = await setPostingKey(newKey);
      if (!saved.ok) {
        setError(saved.error);
        return false;
      }
      savePostingKey(state.currentMemberId, newKey);
      await load();
      return true;
    } finally {
      savingKey.current = false;
    }
  }

  function copyMyKey() {
    if (savingKey.current) return;
    const existing = savedPostingKey(state.currentMemberId);
    if (existing) return void copy(existing, 'key');
    if (key) {
      setError('Your key isn’t saved on this phone. Reset it to get a new one.');
      return;
    }
    // First key: make it here and copy it in the same tap, then save it.
    const newKey = makePostingKey();
    void copy(newKey, 'key');
    void saveNewKey(newKey).then((ok) => ok || setCopied(null));
  }

  async function reset() {
    if (await saveNewKey(makePostingKey())) {
      setResetting('done');
      setCopied(null);
    }
  }

  const lastUsed = key?.lastUsedAt ?? null;
  const connected = lastUsed !== null;

  function statusText(): string {
    if (key === undefined) return 'Checking…';
    if (lastUsed === null) return 'Not connected yet';
    return `✓ Connected as ${me?.name ?? 'you'}. Last used ${usedWhen(lastUsed)}.`;
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          Profile
        </button>
      </div>
      <h1 className="screen-title">Post from the Share menu</h1>
      <p className="lede">
        Finish a game, tap <b>Share</b>, then <b>Add to Brag Board</b>. Your score is posted without opening the app.
      </p>
      <div className="screen-body">
        <p className={connected ? 'status-card on' : 'status-card'} role="status" aria-live="polite">
          {statusText()}
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {resetting === 'done' ? (
          <>
            <h2 className="section-label">New key made. Connect the Shortcut again</h2>
            <ol className="steps">
              <Step title="Copy your new key">
                <CopyButton done={copied === 'key'} onClick={copyMyKey}>
                  Copy new key
                </CopyButton>
              </Step>
              <Step title="Add the Shortcut again, and paste the new key">
                If iPhone asks, tap <b>Replace</b>. <ShortcutLink />
              </Step>
            </ol>
          </>
        ) : connected ? (
          <HowToUse />
        ) : (
          <ol className="steps">
            <Step title="Copy your posting key">
              <CopyButton done={copied === 'key'} onClick={copyMyKey}>
                Copy my key
              </CopyButton>
              It lets the Shortcut post scores as you. It can’t read anything.
            </Step>
            <Step title="Add the Shortcut">
              <ShortcutLink /> Opens the Shortcuts app.
            </Step>
            <Step
              title={
                <>
                  Paste your key when it asks, then tap <b>Add Shortcut</b>
                </>
              }
            >
              Tap the box, then Paste.
            </Step>
            <Step title="Test it">
              <CopyButton done={copied === 'test'} onClick={() => void copy(SHORTCUT_TEST_MESSAGE, 'test')}>
                Copy a test message
              </CopyButton>
              Then open the Shortcuts app and tap <b>Add to Brag Board</b>. Nothing gets posted.
            </Step>
          </ol>
        )}

        {key && resetting !== 'done' && (
          <>
            <h2 className="section-label">Posting key</h2>
            <p className="hint flush">
              Made {shortDate(localDay(new Date(key.createdAt)))}, ends in <b>{key.last4}</b>
            </p>
            {resetting === 'confirm' ? (
              <section className="confirm" role="dialog" aria-labelledby="reset-title">
                <h3 id="reset-title">Reset your posting key?</h3>
                <p className="hint flush">
                  Your Shortcut stops working right away. Posts it already made stay. To use it again, copy the new key
                  and add the Shortcut again.
                </p>
                <button type="button" className="secondary wide danger" onClick={() => void reset()}>
                  Reset key
                </button>
                <button type="button" className="textbtn" onClick={() => setResetting(null)}>
                  Keep my key
                </button>
              </section>
            ) : (
              <div className="row-between">
                {connected && (
                  <CopyButton done={copied === 'key'} onClick={copyMyKey}>
                    Copy key
                  </CopyButton>
                )}
                <button type="button" className="textbtn" onClick={() => setResetting('confirm')}>
                  Reset key
                </button>
              </div>
            )}
            <p className="hint">Reset it if someone else might have your key, or you’ve given your phone away.</p>
          </>
        )}

        <p className="hint">
          You can always post in the app too: Copy in the game, then tap <b>+ Post</b> at the top of the board.
        </p>
      </div>
    </main>
  );
}

function HowToUse() {
  return (
    <>
      <h2 className="section-label">How to use it</h2>
      <ul className="steps">
        <Step
          title={
            <>
              After a game: <b>Share</b> → <b>Add to Brag Board</b>
            </>
          }
        >
          It’s near the bottom of the Share menu. To keep it near the top: Share → <b>Edit Actions</b> → add it to{' '}
          <b>Favorites</b>.
        </Step>
        <Step
          title={
            <>
              Game only has <b>Copy</b>?
            </>
          }
        >
          Copy the result, then tap <b>Add to Brag Board</b> in the Shortcuts app. It posts what you copied.
        </Step>
        <Step
          title={
            <>
              The first time, tap <b>Always Allow</b>
            </>
          }
        >
          iPhone asks before the Shortcut connects to Brag Board and reads what you copied.
        </Step>
      </ul>
    </>
  );
}

function ShortcutLink() {
  return (
    <a className="secondary" href={SHORTCUT_URL ?? undefined} target="_blank" rel="noopener noreferrer">
      Add the Shortcut
    </a>
  );
}

function CopyButton({ done, onClick, children }: { done: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <>
      <button type="button" className="secondary" onClick={onClick}>
        {children}
      </button>
      {done && (
        <span className="copied" role="status">
          ✓ Copied
        </span>
      )}{' '}
    </>
  );
}

function Step({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <li className="step">
      <span>
        <span className="step-title">{title}</span>
        {children && <span className="step-detail">{children}</span>}
      </span>
    </li>
  );
}

/** "today", "yesterday", or "Thu, Dec 17". */
function usedWhen(iso: string): string {
  const day = localDay(new Date(iso));
  const name = relativeDayName(day);
  return name === 'Today' || name === 'Yesterday' ? name.toLowerCase() : shortDate(day);
}
