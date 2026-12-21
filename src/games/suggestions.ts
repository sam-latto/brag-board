import type { CustomGameRule } from './customGame';
import { safeGameUrl } from './links';

/** A game on the hand-picked list the profile suggests (docs/design/profile-v2.md). */
export interface Suggestion {
  gameId: string;
  /** What the game is and how it scores, in one line. Written by us, shown as text. */
  line: string;
  /** The board card's words, after "Strands: ", e.g. "find the theme words in a grid of letters." */
  short: string;
  /** A link for games that have none of their own (the examples). Must be https. */
  url?: string;
}

/**
 * The list shipped with the app, in its own order (ties in the ranking keep it).
 * Every game here must be one the app can read. Keep it in step with
 * supabase/migrations/20261221000000_suggestions.sql; a test checks.
 */
export const SUGGESTIONS: readonly Suggestion[] = [
  {
    gameId: 'contexto',
    line: 'Guess the secret word. Each guess shows how close it is. Fewest guesses wins.',
    short: 'guess the secret word, getting warmer with each try.',
  },
  {
    gameId: 'farflung',
    line: 'A daily geography game scored in kilometres. Highest score wins.',
    short: 'a daily geography game scored in kilometres.',
  },
  {
    gameId: 'paintswirl',
    line: 'A daily colour game, scored out of 300. Highest score wins.',
    short: 'a daily colour game, scored out of 300.',
  },
  {
    gameId: 'closest2thepin',
    line: 'Guess sports numbers from the NFL, NBA and MLB. Highest total wins.',
    short: 'guess sports numbers from the NFL, NBA and MLB.',
  },
  {
    gameId: 'krillion',
    line: 'A daily puzzle with a points score. Highest score wins.',
    short: 'a daily puzzle with a points score.',
  },
  {
    gameId: 'nyt-mini',
    line: 'A small daily crossword from the New York Times. Fastest time wins.',
    short: 'a small daily crossword from the New York Times.',
  },
  {
    gameId: 'wordle',
    line: 'Guess the five-letter word in six tries. Fewest guesses wins.',
    short: 'guess the five-letter word in six tries.',
  },
];

/**
 * Made-up picks for the sample data only, until real results for new games are
 * added. Each is a sample-only custom game, so it can be added to a group there.
 * They never reach the real app: the database only suggests games in its own list.
 */
export const EXAMPLE_SUGGESTIONS: readonly Suggestion[] = [
  {
    gameId: 'example-strands',
    line: 'Find the theme words in a grid of letters. Fewest hints wins.',
    short: 'find the theme words in a grid of letters.',
    url: 'https://www.nytimes.com/games/strands',
  },
  {
    gameId: 'example-worldle',
    line: 'Name the country from its outline. Fewest guesses wins.',
    short: 'name the country from its outline.',
    url: 'https://worldledaily.com',
  },
  {
    gameId: 'example-waffle',
    line: 'Swap letters to fix a grid of words. Most swaps left wins.',
    short: 'swap letters to fix a grid of words.',
    url: 'https://wafflegame.net/daily',
  },
];

export const EXAMPLE_GAMES: readonly CustomGameRule[] = [
  { id: 'example-strands', name: 'Strands', direction: 'lower', matchText: 'Strands #', scoreIndex: 1, puzzleIndex: 0 },
  {
    id: 'example-worldle',
    name: 'Worldle',
    direction: 'lower',
    matchText: '#Worldle #',
    scoreIndex: 1,
    puzzleIndex: 0,
  },
  { id: 'example-waffle', name: 'Waffle', direction: 'higher', matchText: '#waffle', scoreIndex: 1, puzzleIndex: 0 },
];

const byId = new Map([...SUGGESTIONS, ...EXAMPLE_SUGGESTIONS].map((s) => [s.gameId, s]));

export function suggestionFor(gameId: string): Suggestion | undefined {
  return byId.get(gameId);
}

/** The pick's own link, if it has a safe one. */
export function suggestionLink(suggestion: Suggestion): string | null {
  return safeGameUrl(suggestion.url);
}
