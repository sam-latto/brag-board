import { useCallback, useEffect, useState } from 'react';
import { useStoreActions } from './store';
import type { Post } from './types';

type Status = 'loading' | 'loaded' | 'failed';

export interface GameDays {
  /** One game's finished days, newest first, each with its posts. */
  days: { day: string; posts: Post[] }[];
  status: Status;
  /** Loads the days before the ones showing, or tries again if that failed. */
  loadMore: () => void;
}

/** A game's finished days in a group, loaded a couple of weeks at a time. Remount it (a React key) for another game. */
export function useGameDays(groupId: string, gameId: string, today: string): GameDays {
  const { getGameDays } = useStoreActions();
  const [byDay, setByDay] = useState<ReadonlyMap<string, Post[]>>(new Map());
  const [latestStatus, setLatestStatus] = useState<Status>('loading');
  const [moreStatus, setMoreStatus] = useState<Status>('loaded');

  /** Loads the days before this one and adds them to the ones showing. */
  const loadBefore = useCallback(
    async (before: string): Promise<Status> => {
      const loaded = await getGameDays(groupId, gameId, before);
      if (!loaded.ok) return 'failed';
      setByDay((shown) => {
        // A day comes whole, so a newer load of one replaces it.
        const merged = new Map(shown);
        for (const { day } of loaded.posts) merged.set(day, []);
        for (const post of loaded.posts) merged.get(post.day)?.push(post);
        return merged;
      });
      return 'loaded';
    },
    [getGameDays, groupId, gameId],
  );

  // The latest days: at first, and again when the app's state changes (getGameDays does too).
  useEffect(() => {
    let isCurrent = true;
    // State is only set once the load answers, not during the effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadBefore(today).then((status) => {
      if (isCurrent) setLatestStatus(status);
    });
    return () => {
      isCurrent = false;
    };
  }, [loadBefore, today]);

  const days = [...byDay].map(([day, posts]) => ({ day, posts })).sort((a, b) => b.day.localeCompare(a.day));
  const loadMore = () => {
    setMoreStatus('loading');
    void loadBefore(days.at(-1)?.day ?? today).then(setMoreStatus);
  };
  // Once days are showing, reloading the latest ones is quiet, even if it fails.
  const status = days.length > 0 || moreStatus === 'loading' ? moreStatus : latestStatus;
  return { days, status, loadMore };
}
