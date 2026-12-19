import { localDay } from '../lib/dates';
import type { Direction, GameDefinition } from './types';

/**
 * A game a group added with paste-and-tap. It is stored as plain data: the app
 * never turns anything a user typed into a pattern or code.
 */
export interface CustomGameRule {
  id: string;
  name: string;
  direction: Direction;
  /** Text every result of this game contains, taken from the sample, e.g. "Quordle #". */
  matchText: string;
  /** Which number in the result (0-based, in reading order) is the score. */
  scoreIndex: number;
  /** Which number is the puzzle number, or null to use the posting date. */
  puzzleIndex: number | null;
}

/** A rule set up with paste-and-tap, before the library gives it an id. */
export type NewCustomGame = Omit<CustomGameRule, 'id'>;

export const ruleLabelFor = (direction: Direction) => (direction === 'higher' ? 'Highest score' : 'Lowest score');

export interface NumberToken {
  /** The number exactly as it appears in the text. */
  text: string;
  /** Its value for ranking. Times such as 1:05 become seconds. */
  value: number;
  /** Where it starts in the text. */
  start: number;
}

/** findNumbers stops after this many; the schema allows score and puzzle indexes below it. */
export const MAX_TOKENS = 200;

/** Finds the numbers in a shared result, in reading order, skipping keycap emoji. */
export function findNumbers(text: string): NumberToken[] {
  const tokens: NumberToken[] = [];
  // A digit that's part of a keycap emoji such as 6️⃣ (6, U+FE0F, U+20E3) isn't a number:
  // splitting it out would break the emoji.
  for (const m of text.matchAll(/(?<!\d)(?:\d+(?::\d{2})+|\d+(?:,\d{3})*(?:\.\d+)?)(?![\d\uFE0F\u20E3])/g)) {
    const raw = m[0];
    const value = raw.includes(':')
      ? raw.split(':').reduce((total, part) => total * 60 + Number(part), 0)
      : Number(raw.replace(/,/g, ''));
    tokens.push({ text: raw, value, start: m.index });
    if (tokens.length >= MAX_TOKENS) break;
  }
  return tokens;
}

/**
 * Picks the text that identifies a game from a sample result: the first line up
 * to its first number, e.g. "Quordle #" from "Quordle #1,042 ...".
 * Returns null when there is nothing distinctive enough to match on.
 */
export function suggestMatchText(sample: string): string | null {
  const firstLine = sample.split('\n').find((line) => /\p{L}/u.test(line)) ?? '';
  const beforeNumber = firstLine.split(/\d/)[0] ?? '';
  const candidate = beforeNumber.trim();
  return /\p{L}{2}/u.test(candidate) ? candidate : null;
}

/** Turns a stored rule into a game the app can read results for. */
export function customGame(rule: CustomGameRule): GameDefinition {
  const needle = rule.matchText.toLowerCase();
  return {
    id: rule.id,
    name: rule.name,
    direction: rule.direction,
    ruleLabel: ruleLabelFor(rule.direction),
    // Without a puzzle number, the puzzle id is the day it was posted.
    puzzleDate: rule.puzzleIndex === null ? (puzzleId) => puzzleId : undefined,
    parse(text, today) {
      if (!needle || !text.toLowerCase().includes(needle)) return null;
      const numbers = findNumbers(text);
      const score = numbers[rule.scoreIndex];
      if (!score) return null;
      const puzzle = rule.puzzleIndex === null ? undefined : numbers[rule.puzzleIndex];
      if (rule.puzzleIndex !== null && !puzzle) return null;
      const puzzleId = puzzle ? String(puzzle.value) : localDay(today);
      return {
        gameId: rule.id,
        puzzleId,
        value: score.value,
        failed: false,
        display: { main: score.text },
      };
    },
  };
}

/** Shortest and longest text a game is recognized by (games.match_text in the schema). */
export const MIN_MATCH_TEXT = 2;
export const MAX_MATCH_TEXT = 60;

/** The text to recognize a game by, from a sample, cut to what the server stores. */
export function draftMatchText(sample: string): string | null {
  const suggested = suggestMatchText(sample);
  return suggested && suggested.slice(0, MAX_MATCH_TEXT).trim();
}

/** A name from the match text: "Quordle #" becomes "Quordle". */
export function suggestGameName(matchText: string): string {
  return matchText.replace(/[^\p{L}\p{N}]+$/u, '');
}

export type SamplePiece = { text: string; number?: undefined } | { text: string; number: number };

/** Splits a sample into plain text and its numbers (by index), for showing the numbers as buttons. */
export function splitAtNumbers(sample: string, numbers: NumberToken[]): SamplePiece[] {
  const pieces: SamplePiece[] = [];
  let at = 0;
  numbers.forEach((token, index) => {
    if (token.start > at) pieces.push({ text: sample.slice(at, token.start) });
    pieces.push({ text: token.text, number: index });
    at = token.start + token.text.length;
  });
  if (at < sample.length) pieces.push({ text: sample.slice(at) });
  return pieces;
}
