import { useCallback, useEffect, useState } from 'react';
import type { Saved } from './store';

export interface Loaded<T> {
  /** Null until it has loaded. */
  data: T | null;
  /** It couldn't load, and there's nothing older to show. */
  failed: boolean;
  retry: () => void;
}

/**
 * Loads something the app's state doesn't hold, and again whenever `load` changes (so
 * wrap it in useCallback). What's shown stays while it reloads, unless `key`, which
 * names the thing being loaded, has changed.
 */
export function useLoaded<T>(key: string, load: () => Promise<Saved<T>>): Loaded<T> {
  const [answer, setAnswer] = useState<{ key: string; data: T | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    void load().then((loaded) => {
      if (!isCurrent) return;
      setAnswer((shown) => (loaded.ok ? { key, data: loaded } : shown?.key === key ? shown : { key, data: null }));
    });
    return () => {
      isCurrent = false;
    };
  }, [key, load, attempt]);

  const retry = useCallback(() => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  }, []);

  const shown = answer?.key === key ? answer : null;
  return { data: shown?.data ?? null, failed: shown !== null && shown.data === null, retry };
}
