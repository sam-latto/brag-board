// Suggested games for the signed-in person (docs/design/profile-v2.md).
import { useCallback, useEffect, useRef, useState } from 'react';
import { customGame } from '../games/customGame';
import { gameLink } from '../games/links';
import { EXAMPLE_GAMES, suggestionFor, suggestionLink, type Suggestion } from '../games/suggestions';
import type { GameDefinition } from '../games/types';
import { allGames, myGroups } from './selectors';
import { useAppState, useStoreActions } from './store';
import type { AppState } from './types';

/**
 * Every game the app knows, plus the sample data's made-up picks, which join the
 * sample library only once added to a group. Only the sample store ever suggests
 * them, so in the real app they're never looked up.
 */
function gamesById(state: AppState): Map<string, GameDefinition> {
  return new Map([...EXAMPLE_GAMES.map(customGame), ...allGames(state)].map((g) => [g.id, g]));
}

export interface SuggestedGame {
  game: GameDefinition;
  suggestion: Suggestion;
  /** Where Try goes, or null if there's no safe link. */
  link: string | null;
}

/**
 * The games to suggest, in the store's order: ones on the shipped list that you
 * haven't hidden or posted, and that at least one of your groups doesn't play yet.
 * The store already leaves out hidden and posted games; filtering again here makes
 * a hide or a new post show at once, before the next load.
 */
export function visibleSuggestions(state: AppState, order: string[], hidden: string[]): SuggestedGame[] {
  const games = gamesById(state);
  const posted = new Set(state.posts.filter((p) => p.memberId === state.currentMemberId).map((p) => p.result.gameId));
  const groups = myGroups(state);
  return order.flatMap((id) => {
    const game = games.get(id);
    const suggestion = suggestionFor(id);
    if (!game || !suggestion || hidden.includes(id) || posted.has(id)) return [];
    if (groups.length > 0 && groups.every((g) => g.gameIds.includes(id))) return [];
    return [{ game, suggestion, link: gameLink(game) ?? suggestionLink(suggestion) }];
  });
}

/** The games you've hidden, for "1 hidden. Show". */
export function hiddenSuggestedGames(state: AppState, hidden: string[]): GameDefinition[] {
  const games = gamesById(state);
  return hidden.flatMap((id) => games.get(id) ?? []);
}

export interface SuggestionsView {
  loaded: boolean;
  error: string | null;
  suggestions: SuggestedGame[];
  hidden: GameDefinition[];
  /** Hides a game ("Not interested"). Resolves false if it couldn't be saved. */
  hide(gameId: string): Promise<boolean>;
  /** Shows a hidden game again, in its place. */
  unhide(gameId: string): Promise<boolean>;
  /** Loads again, after an error. */
  reload(): Promise<void>;
}

interface Loaded {
  order: string[];
  hidden: string[];
}

/** Loads your suggestions (when `enabled`), and hides or shows them again. */
export function useSuggestions(enabled = true): SuggestionsView {
  const state = useAppState();
  const actions = useStoreActions();
  // The actions change with every state change; loading shouldn't.
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const result = await actionsRef.current.getSuggestions();
    if (result.ok) {
      setLoaded({ order: result.order, hidden: result.hidden });
      setError(null);
    } else {
      setError(result.error);
    }
  }, []);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);

  // Hiding updates the list at once, and puts it back if saving fails.
  const hide = useCallback(async (gameId: string) => {
    setLoaded((l) => l && { ...l, hidden: [...l.hidden, gameId] });
    const saved = await actionsRef.current.hideSuggestion(gameId);
    if (!saved.ok) {
      setLoaded((l) => l && { ...l, hidden: l.hidden.filter((id) => id !== gameId) });
      setError(saved.error);
    }
    return saved.ok;
  }, []);

  // Showing again loads the list, since the game's place comes from the store's order.
  const unhide = useCallback(
    async (gameId: string) => {
      const saved = await actionsRef.current.unhideSuggestion(gameId);
      if (!saved.ok) {
        setError(saved.error);
        return false;
      }
      await reload();
      return true;
    },
    [reload],
  );

  return {
    loaded: loaded !== null,
    error,
    suggestions: loaded ? visibleSuggestions(state, loaded.order, loaded.hidden) : [],
    hidden: loaded ? hiddenSuggestedGames(state, loaded.hidden) : [],
    hide,
    unhide,
    reload,
  };
}
