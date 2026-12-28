import { useCallback, useRef, useState } from 'react';
import type { PostingKeyInfo } from './types';

/** What's known about the posting key: null if they haven't made one, undefined until a check works. */
type KnownKey = PostingKeyInfo | null | undefined;

/**
 * Holds the latest answer about the posting key, from any check, apart from the boards: a
 * failed check keeps the last answer, and never fails a load. Checks can overlap, so an
 * answer is ignored once a newer one is in, or once a new key has been made since it started.
 */
export function useKnownPostingKey<Failed extends { error: unknown }>(
  fetchKey: () => Promise<{ postingKey: PostingKeyInfo | null } | Failed>,
) {
  const [knownKey, setKnownKey] = useState<KnownKey>(undefined);
  const started = useRef(0);
  const applied = useRef(0);

  const apply = useCallback((order: number, key: PostingKeyInfo | null) => {
    if (order < applied.current) return;
    applied.current = order;
    setKnownKey(key);
  }, []);

  const checkKey = useCallback(async () => {
    const order = ++started.current;
    const found = await fetchKey();
    if ('postingKey' in found) apply(order, found.postingKey);
    return found;
  }, [fetchKey, apply]);

  /** A key was just made, so any check already on its way is out of date. */
  const keyMade = useCallback((key: PostingKeyInfo) => apply(++started.current, key), [apply]);

  return { knownKey, checkKey, keyMade };
}
