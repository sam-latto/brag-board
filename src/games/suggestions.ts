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
 * suggested_games in supabase/migrations; a test checks.
 */
export const SUGGESTIONS: readonly Suggestion[] = [
  {
    gameId: 'connections',
    line: 'Sort 16 words into four groups of four. Fewest mistakes wins.',
    short: 'sort 16 words into four groups of four.',
  },
  {
    gameId: 'strands',
    line: 'Find the theme words in a grid of letters. Fewest hints wins.',
    short: 'find the theme words in a grid of letters.',
  },
  {
    gameId: 'jinxed',
    line: 'Answer three trivia prompts. Rarer answers score more. Highest score wins.',
    short: 'answer three trivia prompts, where rarer answers score more.',
  },
  {
    gameId: 'karman',
    line: 'Guess seven numbers and bet on how sure you are. Highest climb wins.',
    short: 'guess seven numbers and bet on how sure you are.',
  },
  {
    gameId: 'contexto',
    line: 'Guess the secret word. Each guess shows how close it is. Fewest guesses wins.',
    short: 'guess the secret word, getting warmer with each try.',
  },
  {
    gameId: 'farflung',
    line: 'Answer map prompts by dropping pins. Rarer places score more kilometres. Highest score wins.',
    short: 'answer map prompts, where rarer places score more.',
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
    line: 'A daily trivia game where rarer answers score more. Highest score wins.',
    short: 'a daily trivia game where rarer answers score more.',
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
    gameId: 'example-travle',
    line: 'Link two countries through their neighbours. Fewest extra guesses wins.',
    short: 'link two countries through their neighbours.',
    url: 'https://travle.earth',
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
  { id: 'example-travle', name: 'Travle', direction: 'lower', matchText: '#travle #', scoreIndex: 1, puzzleIndex: 0 },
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
