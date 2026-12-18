import { useState } from 'react';
import { NameForm } from '../components/NameForm';
import { useAuth } from '../data/auth';
import { readClipboardText } from '../lib/copiedResult';
import { inviteFromPaste } from '../lib/inviteCode';

interface Props {
  /** From an invite link, or pasted here. */
  inviteCode: string | null;
  stepLabel?: string;
  /**
   * Offers "Paste invite" when there's no invite yet. Used in the home-screen app,
   * which always opens at "/" and so loses the invite link (see add-to-home-screen.md).
   */
  onPasteInvite?: (code: string | null) => void;
}

/** The first screen for someone new: pick a name and you're in. No email or password. */
export function SignUp({ inviteCode, stepLabel, onPasteInvite }: Props) {
  const { signUp } = useAuth();
  const invited = inviteCode !== null;
  return (
    <NameForm
      title={invited ? 'You’re invited!' : 'Welcome to Brag Board'}
      lede={
        <>
          {invited
            ? 'Pick a name, then you can join your friends’ group. '
            : 'Keep your group’s daily game scores in one place. Pick a name to start. '}
          <b>Your account is saved on this phone.</b>
        </>
      }
      stepLabel={stepLabel}
      aboveField={onPasteInvite && <InviteRow inviteCode={inviteCode} onPasteInvite={onPasteInvite} />}
      submitLabel={invited ? 'Continue' : 'Get started'}
      busyLabel="Starting…"
      save={signUp}
    />
  );
}

function InviteRow({
  inviteCode,
  onPasteInvite,
}: {
  inviteCode: string | null;
  onPasteInvite: (code: string | null) => void;
}) {
  if (!inviteCode) return <PasteInvite onFound={onPasteInvite} />;
  return (
    <div className="invite-row">
      <span role="status">
        ✓ Invite code <b>{inviteCode}</b>. You’ll join after picking a name.
      </span>
      <button type="button" className="textbtn" onClick={() => onPasteInvite(null)}>
        Change
      </button>
    </div>
  );
}

function PasteInvite({ onFound }: { onFound: (code: string) => void }) {
  const [notFound, setNotFound] = useState(false);
  const [reading, setReading] = useState(false);

  async function paste() {
    setReading(true);
    // Only from this tap: iPhone first shows its own Paste button.
    const code = inviteFromPaste(await readClipboardText());
    setReading(false);
    if (code) onFound(code);
    else setNotFound(true);
  }

  return (
    <div className="invite-row">
      <span>
        <b className="row-title">Got an invite?</b>
        <span className="hint flush">Paste the link or code you copied.</span>
      </span>
      <button type="button" className="secondary" onClick={() => void paste()} disabled={reading}>
        Paste invite
      </button>
      {notFound && (
        <p className="error" role="alert">
          We couldn’t find an invite in what you copied. Paste it again, or type the code after you pick a name.
        </p>
      )}
    </div>
  );
}
