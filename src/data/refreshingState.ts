import { useCallback, useEffect, useRef, useState } from 'react';
import { useWhenShownAgain } from '../lib/whenShownAgain';

export interface RefreshingState<T> {
  /** Null until the first load succeeds. */
  state: T | null;
  loadError: string | null;
  /** Loads again. Resolves false if it failed (loadError then says so). */
  reload: () => Promise<boolean>;
}

/**
 * Holds what `loadAll` loads: once on mount, again on `reload()`, and quietly each
 * time the app comes back on screen (say, after posting from the Share menu, or
 * while friends posted).
 *
 * Loads can overlap, so a result is applied unless a load started later has already
 * been applied, and a failure is reported only if nothing newer has been applied.
 * A failed quiet load keeps what's shown, with no error, unless nothing has loaded yet.
 *
 * Remount the caller (a React key) when `loadAll` starts loading someone else's data,
 * as `Root.tsx` does per account: that also clears what's shown. Even without it, a
 * load for an old `loadAll` is never applied.
 */
export function useRefreshingState<T>(loadAll: () => Promise<T>, failedMessage: string): RefreshingState<T> {
  const [state, setState] = useState<T | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // False once unmounted (e.g. a new account replaces the store), so a late answer is ignored.
  const mounted = useRef(true);
  const loadsStarted = useRef(0);
  /** The number of the newest load whose result is shown; 0 before any has loaded. */
  const loadApplied = useRef(0);
  const quietLoadRunning = useRef(false);
  /** The `loadAll` in use. A load started with an older one is ignored when it answers. */
  const currentLoadAll = useRef(loadAll);

  /** Loads and applies the result. Rejects only if it failed and nothing newer has been applied. */
  const loadAndApply = useCallback(async (): Promise<void> => {
    const thisLoad = ++loadsStarted.current;
    const isCurrent = () => mounted.current && currentLoadAll.current === loadAll;
    try {
      const loaded = await loadAll();
      if (!isCurrent() || thisLoad < loadApplied.current) return;
      loadApplied.current = thisLoad;
      setState(loaded);
      setLoadError(null);
    } catch (error) {
      if (isCurrent() && thisLoad > loadApplied.current) throw error;
    }
  }, [loadAll]);

  const reload = useCallback(async (): Promise<boolean> => {
    try {
      await loadAndApply();
      return true;
    } catch {
      setLoadError(failedMessage);
      return false;
    }
  }, [loadAndApply, failedMessage]);

  useWhenShownAgain(() => {
    // Switching back and forth quickly, or both "shown" events at once, starts one load, not several.
    if (quietLoadRunning.current) return;
    quietLoadRunning.current = true;
    loadAndApply()
      .catch(() => {
        // With nothing loaded yet, say so (with Try again) rather than "Loading…" for good.
        if (loadApplied.current === 0) setLoadError(failedMessage);
      })
      .finally(() => {
        quietLoadRunning.current = false;
      });
  });

  useEffect(() => {
    mounted.current = true;
    currentLoadAll.current = loadAll;
    // State is only set once the load answers (after an await), not during the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAndApply().catch(() => setLoadError(failedMessage));
    return () => {
      mounted.current = false;
    };
  }, [loadAll, loadAndApply, failedMessage]);

  return { state, loadError, reload };
}
