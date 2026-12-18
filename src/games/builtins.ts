import { addDays } from '../lib/dates';
import { formatDuration, isoDate, isoDateWithoutYear, parseGroupedInt } from './text';
import type { GameDefinition } from './types';

// Every pattern below is fixed and written by us. User text is only ever matched
// against these, never turned into a pattern.

/** The day of Wordle #0. Puzzle n is n days later (Wordle 2,007 is Dec 17, 2026). */
export const WORDLE_DAY_ZERO = '2021-06-19';

/** For games whose puzzle id is already its date. */
const dateIsPuzzleId = (puzzleId: string) => (/^\d{4}-\d{2}-\d{2}$/.test(puzzleId) ? puzzleId : null);

const wordle: GameDefinition = {
  id: 'wordle',
  name: 'Wordle',
  url: 'https://www.nytimes.com/games/wordle',
  direction: 'lower',
  ruleLabel: 'Fewest guesses',
  puzzleDate: (puzzleId) => (/^\d+$/.test(puzzleId) ? addDays(WORDLE_DAY_ZERO, Number(puzzleId)) : null),
  parse(text) {
    const m = /\bWordle\s+(\d[\d,.]*)\s+([1-6X])\/6(\*)?/i.exec(text);
    if (!m) return null;
    const [, puzzle = '', guesses = '', hard] = m;
    const failed = guesses.toUpperCase() === 'X';
    const hardMode = hard === '*';
    return {
      gameId: 'wordle',
      puzzleId: String(parseGroupedInt(puzzle)),
      value: failed ? null : Number(guesses),
      failed,
      display: { main: failed ? 'X' : guesses, suffix: hardMode ? '/6*' : '/6' },
      note: hardMode ? 'hard mode' : undefined,
    };
  },
};

const nytMini: GameDefinition = {
  id: 'nyt-mini',
  name: 'NYT Mini',
  url: 'https://www.nytimes.com/crosswords/game/mini',
  direction: 'lower',
  ruleLabel: 'Fastest time',
  puzzleDate: dateIsPuzzleId,
  parse(text) {
    const m =
      /\bsolved the (\d{1,2})\/(\d{1,2})\/(\d{4}) New York Times Mini Crossword in (?:(\d+):)?(\d{1,2}):(\d{2})\b/i.exec(
        text,
      );
    if (!m) return null;
    const [, month, day, year, hours = '0', minutes = '0', seconds = '0'] = m;
    const puzzleId = isoDate(Number(year), Number(month), Number(day));
    if (!puzzleId) return null;
    const total = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    return {
      gameId: 'nyt-mini',
      puzzleId,
      value: total,
      failed: false,
      display: { main: formatDuration(total) },
    };
  },
};

const krillion: GameDefinition = {
  id: 'krillion',
  name: 'Krillion',
  url: 'https://krillion.io',
  direction: 'higher',
  ruleLabel: 'Highest score',
  parse(text) {
    // The score is on the line right after the "Krillion #155" header.
    const m = /\bKrillion\s+#(\d+)[^\n]*\n[ \t]*(\d[\d,]*)[ \t]*$/im.exec(text);
    if (!m) return null;
    const [, puzzle = '', score = ''] = m;
    const value = parseGroupedInt(score);
    return {
      gameId: 'krillion',
      puzzleId: puzzle,
      value,
      failed: false,
      display: { main: String(value) },
    };
  },
};

const closestToThePin: GameDefinition = {
  id: 'closest2thepin',
  name: 'Closest2thePin',
  url: 'https://closest2thepin.app',
  direction: 'higher',
  ruleLabel: 'Highest, of 300',
  puzzleDate: dateIsPuzzleId,
  parse(text, today) {
    const header = /\bClosest To The Pin\s*[·•-]\s*([A-Za-z]{3,9})\.?\s+(\d{1,2})\b/i.exec(text);
    const total = /\bTotal:\s*(\d+)\s*\/\s*(\d+)/i.exec(text);
    if (!header || !total) return null;
    const puzzleId = isoDateWithoutYear(header[1] ?? '', Number(header[2]), today);
    if (!puzzleId) return null;
    const [, score = '', max = ''] = total;
    return {
      gameId: 'closest2thepin',
      puzzleId,
      value: Number(score),
      failed: false,
      display: { main: score, suffix: `/${max}` },
    };
  },
};

const paintSwirl: GameDefinition = {
  id: 'paintswirl',
  name: 'PaintSwirl',
  url: 'https://paintswirl.com',
  direction: 'higher',
  ruleLabel: 'Highest, of 300',
  parse(text) {
    const m = /\bPaintSwirl\s+#(\d+)\s*[—–:-]\s*(\d+)\s*\/\s*(\d+)/i.exec(text);
    if (!m) return null;
    const [, puzzle = '', score = '', max = ''] = m;
    return {
      gameId: 'paintswirl',
      puzzleId: puzzle,
      value: Number(score),
      failed: false,
      display: { main: score, suffix: `/${max}` },
    };
  },
};

const farflung: GameDefinition = {
  id: 'farflung',
  name: 'Farflung',
  url: 'https://farflung.game',
  direction: 'higher',
  ruleLabel: 'Highest, of 500 km',
  parse(text) {
    const m = /\bFarflung\s+#(\d+)\s*[·•-]\s*(\d+)\s*\/\s*(\d+)\s*km\b/i.exec(text);
    if (!m) return null;
    const [, puzzle = '', score = ''] = m;
    return {
      gameId: 'farflung',
      puzzleId: puzzle,
      value: Number(score),
      failed: false,
      display: { main: score, suffix: ' km' },
    };
  },
};

const contexto: GameDefinition = {
  id: 'contexto',
  name: 'Contexto',
  url: 'https://contexto.me',
  direction: 'lower',
  ruleLabel: 'Fewest guesses',
  puzzleDate: dateIsPuzzleId,
  parse(text) {
    const m = /\bplayed contexto\.me (\d{1,2})\/(\d{1,2})\/(\d{4})\b([^\n]*)/i.exec(text);
    if (!m) return null;
    const [, month, day, year, rest = ''] = m;
    const puzzleId = isoDate(Number(year), Number(month), Number(day));
    if (!puzzleId) return null;
    if (/\bgave up\b/i.test(rest)) {
      return {
        gameId: 'contexto',
        puzzleId,
        value: null,
        failed: true,
        display: { main: 'Gave up', kind: 'word' },
      };
    }
    const solved = /\bgot it in (\d+) guess/i.exec(rest);
    if (!solved) return null;
    const guesses = solved[1] ?? '';
    return {
      gameId: 'contexto',
      puzzleId,
      value: Number(guesses),
      failed: false,
      display: { main: guesses },
    };
  },
};

/** The games every group starts with, in the order the grid shows them. */
export const BUILTIN_GAMES: readonly GameDefinition[] = [
  wordle,
  nytMini,
  krillion,
  closestToThePin,
  paintSwirl,
  farflung,
  contexto,
];
