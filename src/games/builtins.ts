import { addDays } from '../lib/dates';
import { emojiRows, formatDuration, isoDate, isoDateWithoutYear, parseGroupedInt } from './text';
import type { GameDefinition } from './types';

// Every pattern below is fixed and written by us. User text is only ever matched
// against these, never turned into a pattern.

/** The day of Wordle #0. Puzzle n is n days later (Wordle 2,007 is Dec 17, 2026). */
export const WORDLE_DAY_ZERO = '2021-06-19';

/** The day before Connections #1. Puzzle n is n days later (Connections 1291 is Dec 23, 2026). */
export const CONNECTIONS_DAY_ZERO = '2023-06-11';

/** For games with one numbered puzzle a day: the day of puzzle n, counted from `dayZero`. */
const daysAfter = (dayZero: string) => (puzzleId: string) =>
  /^\d+$/.test(puzzleId) ? addDays(dayZero, Number(puzzleId)) : null;

/** The day before Strands #1. Puzzle n is n days later (Strands 1025 is Dec 23, 2026). */
export const STRANDS_DAY_ZERO = '2024-03-03';

/** For games whose puzzle id is already its date. */
const dateIsPuzzleId = (puzzleId: string) => (/^\d{4}-\d{2}-\d{2}$/.test(puzzleId) ? puzzleId : null);

const wordle: GameDefinition = {
  id: 'wordle',
  name: 'Wordle',
  url: 'https://www.nytimes.com/games/wordle',
  direction: 'lower',
  ruleLabel: 'Fewest guesses',
  averageStyle: { suffix: '/6' },
  puzzleDate: daysAfter(WORDLE_DAY_ZERO),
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
  averageStyle: 'time',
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
  averageStyle: { suffix: '/300' },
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
  averageStyle: { suffix: '/300' },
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
  averageStyle: { suffix: '/500' },
  parse(text) {
    const m = /\bFarflung\s+#(\d+)\s*[·•-]\s*(\d+)\s*\/\s*(\d+)\s*km\b/i.exec(text);
    if (!m) return null;
    const [, puzzle = '', score = '', max = ''] = m;
    return {
      gameId: 'farflung',
      puzzleId: puzzle,
      value: Number(score),
      failed: false,
      display: { main: score, suffix: `/${max}` },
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

/** The wrong guess that ends a Connections game. */
const CONNECTIONS_MAX_MISTAKES = 4;

const connections: GameDefinition = {
  id: 'connections',
  name: 'Connections',
  url: 'https://www.nytimes.com/games/connections',
  direction: 'lower',
  ruleLabel: 'Fewest mistakes',
  perfectIsCommon: true,
  puzzleDate: daysAfter(CONNECTIONS_DAY_ZERO),
  parse(text) {
    const header = /\bConnections\s+Puzzle #(\d{1,5})\b/i.exec(text);
    if (!header) return null;
    const [heading, puzzle = ''] = header;

    // The result has no written score. Each row is one guess: four squares of one
    // colour is a group found, and mixed colours is a mistake.
    const rows = emojiRows(text.slice(header.index + heading.length), /^[🟨🟩🟦🟪]{4}$/u);
    const isGroup = (row: string) => new Set(row).size === 1;
    const found = new Set(rows.filter(isGroup));
    const mistakes = rows.filter((row) => !isGroup(row)).length;

    const solved = found.size === 4 && mistakes < CONNECTIONS_MAX_MISTAKES;
    const failed = found.size < 4 && mistakes === CONNECTIONS_MAX_MISTAKES;
    if (!solved && !failed) return null; // rows are missing, or it isn't a real result
    return {
      gameId: 'connections',
      puzzleId: puzzle,
      value: failed ? null : mistakes,
      failed,
      display: { main: failed ? 'X' : String(mistakes) },
    };
  },
};

const strands: GameDefinition = {
  id: 'strands',
  name: 'Strands',
  url: 'https://www.nytimes.com/games/strands',
  direction: 'lower',
  ruleLabel: 'Fewest hints',
  perfectIsCommon: true,
  puzzleDate: daysAfter(STRANDS_DAY_ZERO),
  parse(text) {
    // The line after the header is the day's theme. A row of marks there means the
    // theme was cut off, and reading on would miss that row's hints.
    const header = /\bStrands #(\d{1,5})[ \t]*\n+(?![ \t]*[🔵🟡💡])[^\n]+/iu.exec(text);
    if (!header) return null;
    const [heading, puzzle = ''] = header;

    // The result has no written score. Each mark is a theme word (blue), the
    // spangram (yellow) or a hint used (bulb). Strands can't be failed, and a
    // finished puzzle always has exactly one spangram.
    const marks = [...emojiRows(text.slice(header.index + heading.length), /^[🔵🟡💡]{1,4}$/u).join('')];
    const count = (mark: string) => marks.filter((m) => m === mark).length;
    if (count('🟡') !== 1 || count('🔵') === 0) return null;
    const hints = count('💡');
    return {
      gameId: 'strands',
      puzzleId: puzzle,
      value: hints,
      failed: false,
      display: { main: String(hints) },
    };
  },
};

const jinxed: GameDefinition = {
  id: 'jinxed',
  name: 'Jinxed',
  url: 'https://jinxed.party',
  direction: 'higher',
  ruleLabel: 'Highest score',
  parse(text) {
    const m = /\bJinxed Daily Brew\s+#(\d{1,6}):\s*(\d[\d,]*) points?\b/i.exec(text);
    if (!m) return null;
    const [, puzzle = '', score = ''] = m;
    const value = parseGroupedInt(score);
    return {
      gameId: 'jinxed',
      puzzleId: puzzle,
      value,
      failed: false,
      display: { main: value.toLocaleString('en-US') },
    };
  },
};

const MILES_PER_KM = 0.621371;

/** How far each guess in a Karman result climbs, in km (a miss is 0). */
const KARMAN_CLIMBS: Readonly<Record<string, number>> = { '💨': 0, '☁': 2, '🎈': 5, '✈': 10, '🛰': 15, '🚀': 20 };

/**
 * A Karman altitude in km, so people who see miles and people who see km rank
 * fairly. Miles are shared rounded (25 km is "16 mi"), so the exact height comes
 * from the row of guesses when it agrees with the miles. A clue shortens a climb
 * without showing in the row, so then the rounded miles are converted, or a small
 * difference goes unnoticed: either way it can be about 1 km off.
 */
function karmanKm(miles: number, text: string): number {
  const guesses = /^[ \t]*(?:[💨☁🎈✈🛰🚀]\uFE0F?){7}[ \t]*$/mu.exec(text)?.[0] ?? '';
  const climbed = [...guesses].reduce((km, guess) => km + (KARMAN_CLIMBS[guess] ?? 0), 0);
  return Math.round(climbed * MILES_PER_KM) === miles ? climbed : Math.round(miles / MILES_PER_KM);
}

const karman: GameDefinition = {
  id: 'karman',
  name: 'Karman',
  url: 'https://karman.day',
  direction: 'higher',
  ruleLabel: 'Highest climb',
  averageStyle: { suffix: ' km' },
  parse(text) {
    // Only the daily flight has a number; "KÁRMÁN Unlimited" isn't the same for everyone.
    const share = text.normalize('NFC');
    const m = /\bK[ÁA]RM[ÁA]N #(\d{1,5}) · (\d{1,3}(?:\.\d)?) (km|mi)\b/i.exec(share);
    if (!m) return null;
    const [, puzzle = '', height = '', unit = ''] = m;
    const inMiles = unit.toLowerCase() === 'mi';
    return {
      gameId: 'karman',
      puzzleId: puzzle,
      value: inMiles ? karmanKm(Number(height), share.slice(m.index)) : Number(height),
      failed: false,
      display: { main: height, suffix: inMiles ? ' mi' : ' km' },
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
  connections,
  strands,
  jinxed,
  karman,
];
