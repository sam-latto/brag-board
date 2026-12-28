import { useEffect, useState, type ReactNode } from 'react';
import { App } from './App';
import { useAuth } from './data/auth';
import { StoreProvider, useStoreStatus } from './data/store';
import { finishIconInvite, takeInviteOutOfIcon } from './lib/iconInvite';
import {
  asksToInstall,
  detectInstallContext,
  installStepSkipped,
  offersPasteInvite,
  rememberInstallStepSkipped,
} from './lib/installContext';
import { forgetJoinCode, normalizeInviteCode } from './lib/inviteCode';
import { AddToHomeScreen } from './screens/AddToHomeScreen';
import { SignUp } from './screens/SignUp';

interface Props {
  initialShare: string | null;
  initialJoin: string | null;
}

/**
 * New on this phone: pick a name. Otherwise: load the person's data, then the app.
 * A shared result or invite link that opened the app is kept through sign-up.
 */
export function Root({ initialShare, initialJoin }: Props) {
  const auth = useAuth();
  const [context] = useState(() => detectInstallContext());
  const [skippedInstall, setSkippedInstall] = useState(installStepSkipped);
  // From the invite link, or pasted on the name step after opening the home-screen icon.
  // Tidied up for showing; a code that can't be tidied goes to the Join screen as typed, to say so there.
  const [joinCode, setJoinCode] = useState(() => initialJoin && (normalizeInviteCode(initialJoin) ?? initialJoin));
  useEffect(() => {
    if (auth.userId) forgetJoinCode();
  }, [auth.userId]);
  const asksForIcon = auth.ready && !auth.userId && asksToInstall(context) && !skippedInstall;
  useEffect(() => {
    if (auth.ready && !asksForIcon) takeInviteOutOfIcon();
  }, [auth.ready, asksForIcon]);
  const finishInvite = () => {
    if (initialJoin) finishIconInvite(initialJoin);
  };
  // Only a real code is shown on the sign-up screens, so a made-up ?join= can't put its own words there.
  const shownInvite = joinCode && normalizeInviteCode(joinCode);
  if (!auth.ready) return <Centered>Loading…</Centered>;
  if (!auth.userId) {
    if (asksForIcon) {
      return (
        <AddToHomeScreen
          context={context}
          inviteCode={shownInvite}
          onContinueInBrowser={() => {
            rememberInstallStepSkipped();
            setSkippedInstall(true);
          }}
        />
      );
    }
    return (
      <SignUp
        inviteCode={shownInvite}
        stepLabel={asksToInstall(context) ? 'Step 2 of 2' : undefined}
        onPasteInvite={offersPasteInvite(context) ? setJoinCode : undefined}
      />
    );
  }
  // The key gives each account a fresh store, so nothing loaded for one can show for another.
  return (
    <StoreProvider key={auth.userId} userId={auth.userId}>
      <WhenLoaded>
        <App initialShare={initialShare} initialJoin={joinCode} onInviteDone={finishInvite} />
      </WhenLoaded>
    </StoreProvider>
  );
}

/** Shows the app once loaded. If a later refresh fails, a banner says so above it. */
function WhenLoaded({ children }: { children: ReactNode }) {
  const { loaded, loadError, refresh } = useStoreStatus();
  const retry = (
    <button type="button" className="textbtn" onClick={() => void refresh()}>
      Try again
    </button>
  );
  if (!loaded) {
    return (
      <Centered>
        {loadError ?? 'Loading your groups…'}
        {loadError && <span className="block">{retry}</span>}
      </Centered>
    );
  }
  return (
    <>
      {loadError && (
        <p className="load-banner" role="alert">
          Saved, but couldn’t refresh. {retry}
        </p>
      )}
      {children}
    </>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="app">
      <p className="centered" role="status">
        {children}
      </p>
    </main>
  );
}
