import { useEffect, useRef } from 'react';

/**
 * Calls `onShown` each time the app comes back on screen: after switching back
 * from another app or tab, or when iPhone wakes the home-screen app from memory.
 * Not on the first load.
 */
export function useWhenShownAgain(onShown: () => void) {
  // A ref, so a new callback each render doesn't re-add the listeners.
  const latest = useRef(onShown);
  useEffect(() => {
    latest.current = onShown;
  });

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    // A page restored from the back-forward cache gets pageshow, not visibilitychange.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) latest.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);
}
