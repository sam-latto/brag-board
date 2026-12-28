import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { useStoreActions, type GroupPreview } from '../data/store';
import { WRONG_INVITE_CODE } from '../data/validation';
import { plural } from '../lib/plural';

interface Props {
  /** From an invite link, if the person opened one. */
  initialCode?: string;
  /** Group ids the person is already in. */
  myGroupIds: string[];
  onJoined: (groupId: string) => void;
  /** `lookUpFailed`: the last look-up didn't work (no connection, say), so they may not be turning it down. */
  onCancel: (lookUpFailed: boolean) => void;
}

/** Join with an invite link or code: look up the group, show what it is, then confirm. */
export function JoinGroup({ initialCode = '', myGroupIds, onJoined, onCancel }: Props) {
  const { previewGroup, joinGroup } = useStoreActions();
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<GroupPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookUpFailed, setLookUpFailed] = useState(false);

  // The store cleans up the code (case, look-alike letters, whole links).
  async function lookUp() {
    setError(null);
    setBusy(true);
    const found = await previewGroup(code);
    setBusy(false);
    setLookUpFailed(!found.ok);
    if (!found.ok) setError(found.error);
    else if (!found.preview) setError(WRONG_INVITE_CODE);
    else setPreview(found.preview);
  }

  // `code` can't change while the preview shows, so this joins the group previewed.
  async function join() {
    setBusy(true);
    const joined = await joinGroup(code);
    setBusy(false);
    if (joined.ok) onJoined(joined.groupId);
    else setError(joined.error);
  }

  const alreadyIn = preview && myGroupIds.includes(preview.groupId);

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={() => onCancel(lookUpFailed)}>
          <Chevron dir="left" />
          Cancel
        </button>
      </div>
      <h1 className="screen-title">Join a group</h1>
      {preview ? (
        <div className="screen-body">
          <div className="group-card">
            <b>{preview.name}</b>
            <span>{plural(preview.memberCount, 'person', 'people')}</span>
          </div>
          {alreadyIn ? (
            <>
              <p className="hint">You’re already in this group.</p>
              <button type="button" className="primary" onClick={() => onJoined(preview.groupId)}>
                Go to {preview.name}
              </button>
            </>
          ) : (
            <button type="button" className="primary" disabled={busy} onClick={join}>
              {busy ? 'Joining…' : `Join ${preview.name}`}
            </button>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="textbtn"
            onClick={() => {
              setPreview(null);
              setCode('');
              setError(null);
            }}
          >
            Use a different code
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookUp();
          }}
        >
          <p className="lede">
            {initialCode
              ? 'You opened an invite link. Tap Find group to see which group it’s for.'
              : 'Paste the invite link, or type the code a friend gave you.'}
          </p>
          <div className="screen-body">
            <label className="field-label" htmlFor="invite-code">
              Invite link or code
            </label>
            <input
              id="invite-code"
              className="input invite"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={1000}
              placeholder="XXXX-XXXX-XXXX"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError(null);
              }}
            />
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary" disabled={!code.trim() || busy}>
              {busy ? 'Checking…' : 'Find group'}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
