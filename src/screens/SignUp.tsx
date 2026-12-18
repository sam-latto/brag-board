import { NameForm } from '../components/NameForm';
import { useAuth } from '../data/auth';

/** The first screen for someone new: pick a name and you're in. No email or password. */
export function SignUp({ invited }: { invited: boolean }) {
  const { signUp } = useAuth();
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
      submitLabel={invited ? 'Continue' : 'Get started'}
      busyLabel="Starting…"
      save={signUp}
    />
  );
}
