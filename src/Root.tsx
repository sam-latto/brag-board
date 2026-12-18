import type { ReactNode } from 'react';
import { App } from './App';
import { useAuth } from './data/auth';
import { StoreProvider, useStoreStatus } from './data/store';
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
  if (!auth.ready) return <Centered>Loading…</Centered>;
  if (!auth.userId) return <SignUp invited={initialJoin !== null} />;
  return (
    <StoreProvider key={auth.userId} userId={auth.userId}>
      <WhenLoaded>
        <App initialShare={initialShare} initialJoin={initialJoin} />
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
