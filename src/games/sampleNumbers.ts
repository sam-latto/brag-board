// What the numbers in a pasted sample look like, for asking which one is the
// score and guessing the puzzle number (docs/design/pick-score.md). The patterns
// are fixed: nothing in the pasted text is ever turned into one.
import { hasLetters, type NumberToken } from './customGame';

/** Where a number that's unlikely to be the score comes from. */
export type ExtraKind = 'date' | 'link' | 'total';

export interface SampleNumber {
  /** Its place in findNumbers, which is what a rule stores. */
  index: number;
  text: string;
  /** The rest of its line, cut short around it. */
  before: string;
  after: string;
  /** The line above, for a number that has a line to itself. */
  under: string | null;
  /** Something else to know when picking it. */
  note: string | null;
  /** Set for numbers kept behind "more numbers". */
  extra: ExtraKind | null;
}

const LINK = /https?:\/\/\S+|www\.\S+|[\p{L}\d-]{1,63}\.[\p{L}.]{2,63}\/\S*/gu;
const NUMERIC_DATE = /(?<!\d)(?:\d{4}([/.-])\d{1,2}\1\d{1,2}|\d{1,2}([/.-])\d{1,2}\2(?:\d{4}|\d{2}))(?!\d)/g;
const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const WRITTEN_DATE = new RegExp(
  `\\b${MONTH}\\.? \\d{1,2}(?:st|nd|rd|th)?\\b(?:,? \\d{4}\\b)?|\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH}\\b(?:\\.?,? \\d{4}\\b)?`,
  'g',
);
/** Times such as "2m 14s" or "1h 2m 3s", which are read as separate numbers. */
const HOURS = '(?:hours?|hrs?|h)';
const MINUTES = '(?:minutes?|mins?|m)';
const SECONDS = '(?:seconds?|secs?|s)';
const JOIN = ',?(?: and)? ?';
const SPLIT_TIME = new RegExp(
  `(?<!\\d)\\d+ ?(?:${HOURS}${JOIN}\\d+ ?${MINUTES}(?:${JOIN}\\d+ ?${SECONDS})?|${MINUTES}${JOIN}\\d+ ?${SECONDS})(?!\\p{L})`,
  'giu',
);

/** What comes before the total in "3/6", "186 / 300", "3 of 6" and a failed "X/6". */
const BEFORE_TOTAL = /(?:\d|\bX) ?(?:\/| (?:out )?of) ?$/i;
const TOTAL_FOLLOWS = /^ ?(?:\/|(?:out )?of ) ?\d/i;

const NUMBER_MARK = '(?:#|№|\\bN[º°]|\\bNo\\.)';
const AFTER_MARK = new RegExp(`${NUMBER_MARK} ?$`, 'i');
const AFTER_PUZZLE_MARK = new RegExp(`\\bPuzzle ?${NUMBER_MARK} ?$`, 'i');
const AFTER_PUZZLE = /\bPuzzle ?$/i;
/** A place in the standings, not a puzzle: "ranked #4", "🏆 #1". */
const AFTER_RANK = new RegExp(`(?:\\b(?:rank(?:ed|ing)?|place|position|top)|🏆|🥇|🏅) ?${NUMBER_MARK} ?$`, 'i');
/** "Puzzle" on its own says little: "Puzzle 500 pieces" and "Puzzle 5x5" aren't puzzle numbers, so nothing may follow but punctuation. */
const NOTHING_FOLLOWS = /^ ?(?:$|[:,.;!)|·•](?!\d)|[-–—] )/;

/** Only the start of a number or word: "#1st", or "#1 234" with a space for thousands. */
const NOT_WHOLE = /^(?:\p{L}|[ \u00a0\u202f]\d{3}(?!\d))/u;

/** The most of its line to show on each side of a number, in characters as people see them. */
const MAX_AROUND = 32;
const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The words on each side of a number in its line, cut short but never through an emoji. */
function wordsAround({ line, at, token }: Placed, characterStarts: number[]): { before: string; after: string } {
  const start = line.length - line.trimStart().length;
  const end = line.trimEnd().length;
  const numberEnd = at + token.text.length;
  const beforeStarts = characterStarts.filter((c) => c >= start && c < at);
  const afterStarts = characterStarts.filter((c) => c >= numberEnd && c < end);
  const from = beforeStarts.at(-MAX_AROUND);
  const to = afterStarts[MAX_AROUND];
  return {
    before: beforeStarts.length > MAX_AROUND ? `…${line.slice(from, at)}` : line.slice(Math.min(start, at), at),
    after: to === undefined ? line.slice(numberEnd, Math.max(end, numberEnd)) : `${line.slice(numberEnd, to)}…`,
  };
}

const startsOf = (text: string) => Array.from(characters.segment(text), (c) => c.index);

/** The start of a line, cut the same way. */
function cutEnd(text: string): string {
  const to = startsOf(text)[MAX_AROUND];
  return to === undefined ? text : `${text.slice(0, to)}…`;
}

/** Where dates, links and split times are in a line, as [start, end) pairs. */
interface Spans {
  links: [number, number][];
  dates: [number, number][];
  times: [number, number][];
}

const spansOf = (line: string, pattern: RegExp) =>
  Array.from(line.matchAll(pattern), (m): [number, number] => [m.index, m.index + m[0].length]);

const findSpans = (line: string): Spans => ({
  links: spansOf(line, LINK),
  dates: [...spansOf(line, NUMERIC_DATE), ...spansOf(line, WRITTEN_DATE)],
  times: spansOf(line, SPLIT_TIME),
});

interface Placed {
  token: NumberToken;
  line: string;
  /** Shared by all the numbers on a line, so a line full of numbers is searched only once. */
  spans: Spans;
  /** Where the number starts in its line. */
  at: number;
  lineIndex: number;
}

/** Each number with its line. Numbers never cross lines. */
function place(sample: string, numbers: NumberToken[]): { lines: string[]; placed: Placed[] } {
  const lines = sample.split('\n');
  const placed: Placed[] = [];
  let lineIndex = 0;
  let lineStart = 0;
  let spans: Spans | null = null;
  for (const token of numbers) {
    while (token.start > lineStart + lines[lineIndex]!.length) {
      lineStart += lines[lineIndex]!.length + 1;
      lineIndex += 1;
      spans = null;
    }
    spans ??= findSpans(lines[lineIndex]!);
    placed.push({ token, line: lines[lineIndex]!, spans, at: token.start - lineStart, lineIndex });
  }
  return { lines, placed };
}

const isInside = (spans: [number, number][], at: number) => spans.some(([start, end]) => at >= start && at < end);

const textBefore = ({ line, at }: Placed) => line.slice(0, at);
const textAfter = ({ line, at, token }: Placed) => line.slice(at + token.text.length);

function extraKind(number: Placed): ExtraKind | null {
  const { at, spans } = number;
  if (isInside(spans.links, at)) return 'link';
  if (isInside(spans.dates, at)) return 'date';
  return BEFORE_TOTAL.test(textBefore(number)) ? 'total' : null;
}

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

/** Every number in a sample with the words around it, in reading order. */
export function describeNumbers(sample: string, numbers: NumberToken[]): SampleNumber[] {
  const { lines, placed } = place(sample, numbers);
  // Once per line: finding where characters start is slow, and a line can hold many numbers.
  const characterStarts = new Map([...new Set(placed.map((p) => p.lineIndex))].map((i) => [i, startsOf(lines[i]!)]));
  return placed.map((number, index) => {
    const { token, lineIndex } = number;
    const { before, after } = wordsAround(number, characterStarts.get(lineIndex)!);
    const isAlone = !before && !after;
    const above = lines
      .slice(0, lineIndex)
      .reverse()
      .find((line) => line.trim());
    const twins = placed.filter((p) => p.lineIndex === lineIndex && p.token.text === token.text);
    const note = isInside(number.spans.times, number.at)
      ? 'Only part of the time'
      : twins.length > 1
        ? `${ordinal(twins.indexOf(number) + 1)} ${token.text} on this line`
        : null;
    return {
      index,
      text: token.text,
      before,
      after,
      under: isAlone && above ? cutEnd(above.trim()) : null,
      note,
      extra: extraKind(number),
    };
  });
}

/** Whether a number could be a puzzle number: whole, and not a percentage or too big to count up from. */
function couldBePuzzle(number: Placed): boolean {
  return (
    /^[\d,]+$/.test(number.token.text) && Number.isSafeInteger(number.token.value) && !/^ ?%/.test(textAfter(number))
  );
}

/** The numbers someone can choose as the puzzle number, by index. */
export function puzzleChoices(sample: string, numbers: NumberToken[], scoreIndex: number): number[] {
  const { placed } = place(sample, numbers);
  return placed.flatMap((number, index) => (index !== scoreIndex && couldBePuzzle(number) ? [index] : []));
}

/**
 * Guesses which number is the puzzle number, or null to use the posting date.
 * It only guesses from a "#", "No." or "Puzzle" right before the number, and gives up
 * if two different numbers fit: a wrong puzzle number can stop people posting
 * a new day's score, while the date always allows one a day.
 */
export function guessPuzzleIndex(sample: string, numbers: NumberToken[], scoreIndex: number | null): number | null {
  const { lines, placed } = place(sample, numbers);
  const titleLine = lines.findIndex(hasLetters);
  const fits = placed.flatMap((number, index) => {
    const before = textBefore(number);
    const after = textAfter(number);
    const isMarked =
      AFTER_PUZZLE_MARK.test(before) ||
      (AFTER_PUZZLE.test(before) && NOTHING_FOLLOWS.test(after)) ||
      (number.lineIndex === titleLine && AFTER_MARK.test(before) && !AFTER_RANK.test(before));
    const fitsRule =
      isMarked &&
      index !== scoreIndex &&
      couldBePuzzle(number) &&
      extraKind(number) === null &&
      !NOT_WHOLE.test(after) &&
      !TOTAL_FOLLOWS.test(after);
    return fitsRule ? [{ index, value: number.token.value }] : [];
  });
  const first = fits[0];
  return first && fits.every((f) => f.value === first.value) ? first.index : null;
}

/** What the next puzzle's number should look like, written like this one: "1,042" gives "1,043". */
export function nextPuzzleText({ text, value }: NumberToken): string {
  const next = value + 1;
  return text.includes(',') ? next.toLocaleString('en-US') : String(next).padStart(text.length, '0');
}
