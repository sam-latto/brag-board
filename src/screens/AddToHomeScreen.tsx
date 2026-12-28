import { useEffect, useRef, useState, type ReactNode } from 'react';
import { inviteLink } from '../lib/inviteCode';
import { isIpad, type PhoneBrowser } from '../lib/installContext';
import { promptInstall, useInstallPrompt } from '../lib/installPrompt';

interface Props {
  context: PhoneBrowser;
  /** From an invite link. On iPhone the icon carries it into the app (src/lib/iconInvite.ts). */
  inviteCode: string | null;
  onContinueInBrowser: () => void;
}

/**
 * Step 1 of 2 in a phone browser: add Brag Board to the home screen before
 * signing up. On iPhone an account made in the browser doesn't move to the
 * home-screen app, so this comes first. See docs/design/add-to-home-screen.md.
 */
export function AddToHomeScreen({ context, inviteCode, onContinueInBrowser }: Props) {
  return (
    <main className="app screen">
      <div className="screen-top">
        <span className="brand">Brag Board</span>
        <span className="step-label">Step 1 of 2</span>
      </div>
      {context === 'android' ? (
        <AndroidSteps onContinue={onContinueInBrowser} />
      ) : (
        <IosSteps inSafari={context === 'ios-safari'} inviteCode={inviteCode} onContinue={onContinueInBrowser} />
      )}
    </main>
  );
}

/** iPhone and iPad: the same steps, but Share is in a different place. */
function IosSteps({
  inSafari,
  inviteCode,
  onContinue,
}: {
  inSafari: boolean;
  inviteCode: string | null;
  onContinue: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const browser = inSafari ? 'Safari' : 'this browser';
  const onIpad = isIpad();

  if (confirming) {
    return <ConfirmBrowser browser={browser} onBack={() => setConfirming(false)} onContinue={onContinue} />;
  }

  return (
    <>
      <h1 className="screen-title">{inviteCode ? 'You’re invited!' : 'Put Brag Board on your Home Screen'}</h1>
      <p className="lede">
        {inviteCode
          ? 'First put Brag Board on your Home Screen, then join from there. '
          : 'It opens like an app, with no address bar. '}
        <b>Do this first:</b> on {onIpad ? 'iPad' : 'iPhone'}, an account made in {browser} doesn’t move to the Home
        Screen app.
      </p>
      <div className="screen-body">
        <ol className="steps">
          {!inSafari && (
            <Step icon={<SafariIcon />} title="Open this page in Safari">
              <CopyPageLink inviteCode={inviteCode} /> then paste it into Safari’s address bar. Only Safari can add Brag
              Board to your Home Screen.
            </Step>
          )}
          <Step
            icon={<ShareIcon />}
            title={
              <>
                Tap <b>Share</b>
              </>
            }
          >
            At the {onIpad ? 'top right' : 'bottom'} of Safari. Don’t see it? Tap <b>⋯</b> first.
          </Step>
          <Step
            icon={<AddIcon />}
            title={
              <>
                Tap <b>Add to Home Screen</b>, then <b>Add</b>
              </>
            }
          >
            Don’t see it? Tap <b>View More</b>, or scroll down the list.
          </Step>
          <Step icon={<AppIcon />} title="Open Brag Board from your Home Screen">
            {inviteCode ? 'Your invite comes with it. Pick a name, then join.' : 'You pick your name there.'}
          </Step>
        </ol>
        {inviteCode && <InviteBackup code={inviteCode} />}
        <button type="button" className="textbtn" onClick={() => setConfirming(true)}>
          {inviteCode ? 'Join' : 'Continue'} in {browser} instead
        </button>
      </div>
    </>
  );
}

function AndroidSteps({ onContinue }: { onContinue: () => void }) {
  const { canPrompt, installed } = useInstallPrompt();
  if (installed) {
    return (
      <>
        <h1 className="screen-title">Brag Board is installed</h1>
        <p className="lede" role="status">
          ✓ Open Brag Board from your Home screen to pick your name.
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="screen-title">Install Brag Board</h1>
      <p className="lede">
        It opens like an app, and Brag Board shows up in your games’ Share menu, so posting a score is one tap.
      </p>
      <div className="screen-body">
        {canPrompt && (
          <button type="button" className="primary" onClick={() => void promptInstall()}>
            Install Brag Board
          </button>
        )}
        <h2 className="section-label">{canPrompt ? 'No button, or it didn’t work?' : 'How to install'}</h2>
        <ol className="steps">
          <Step
            icon={<span aria-hidden="true">⋮</span>}
            title={
              <>
                Tap <b>⋮</b>
              </>
            }
          >
            Top right of Chrome, or your browser’s menu.
          </Step>
          <Step
            icon={<AddIcon />}
            title={
              <>
                Tap <b>Add to Home screen</b> or <b>Install app</b>
              </>
            }
          >
            The name depends on your phone.
          </Step>
          <Step icon={<AppIcon />} title="Open Brag Board from your Home screen" />
        </ol>
        <button type="button" className="textbtn" onClick={onContinue}>
          Not now, continue in the browser
        </button>
        <p className="hint">Your account works either way.</p>
      </div>
    </>
  );
}

/** On iPhone, staying in the browser costs the account later, so ask first. */
function ConfirmBrowser({
  browser,
  onBack,
  onContinue,
}: {
  browser: string;
  onBack: () => void;
  onContinue: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <section className="screen-body" role="dialog" aria-labelledby="confirm-title">
      <h1 id="confirm-title" ref={title} tabIndex={-1} className="screen-title flush">
        Use Brag Board in {browser}?
      </h1>
      <p className="lede flush">
        That works, but your account will only be in {browser}. If you add Brag Board to your Home Screen later, it
        starts a new account with no groups.
      </p>
      <p className="hint">Posting scores also takes an extra step here.</p>
      <button type="button" className="primary" onClick={onBack}>
        Add to Home Screen first
      </button>
      <button type="button" className="secondary wide" onClick={onContinue}>
        Continue in {browser}
      </button>
    </section>
  );
}

/** In case the icon didn't bring the invite: the code, to paste or type in the app. */
function InviteBackup({ code }: { code: string }) {
  const [status, setStatus] = useState<string | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteLink(code));
      setStatus('✓ Invite copied. Paste it in the app.');
    } catch {
      setStatus('Couldn’t copy. Type the code in the app instead.');
    }
  }
  return (
    <div className="group-card">
      <p className="hint flush">
        If the app doesn’t say “You’re invited!”, use your invite code there:{' '}
        <strong aria-label={`Invite code ${code.split('').join(' ')}`}>{code}</strong>
      </p>
      <button type="button" className="textbtn" onClick={copy}>
        Copy invite
      </button>
      <p className="hint flush" role="status">
        {status}
      </p>
      <p className="hint flush">Already have the app? Copy the invite, then paste it there under Join a group.</p>
    </div>
  );
}

/** Copies this page's address, with the invite if there is one, to open in Safari. */
function CopyPageLink({ inviteCode }: { inviteCode: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="textbtn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(inviteCode ? inviteLink(inviteCode) : window.location.origin);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'Link copied,' : 'Copy the link,'}
    </button>
  );
}

function Step({ icon, title, children }: { icon: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="step">
      <span className="step-icon">{icon}</span>
      <span>
        <span className="step-title">{title}</span>
        {children && <span className="step-detail">{children}</span>}
      </span>
    </li>
  );
}

// Drawn to match the phone's own buttons. Decorative: the text says what to tap.
const svg = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2 };

function ShareIcon() {
  return (
    <svg {...svg} aria-hidden="true">
      <path d="M12 3v12M7 8l5-5 5 5" />
      <path d="M5 11v9h14v-9" />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg {...svg} aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

function SafariIcon() {
  return (
    <svg {...svg} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  );
}

function AppIcon() {
  return <img src="/icon.svg" alt="" width="24" height="24" />;
}
