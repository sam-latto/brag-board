import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findNumbers } from './customGame';
import { MAX_SHARE_LENGTH } from './parseShare';
import { describeNumbers, guessPuzzleIndex, nextPuzzleText, puzzleChoices } from './sampleNumbers';
import { normalizeShareText } from './text';

const CHAINLE = 'Chainle #126 · 2,953 🔗\nBeat 35% of players\n🟧🟥🟨🟧🟩\nhttps://chainle.io';

const describeAll = (sample: string) => describeNumbers(sample, findNumbers(sample));
const extras = (sample: string) => describeAll(sample).flatMap((n) => (n.extra ? [`${n.text} ${n.extra}`] : []));

/** The guessed puzzle number as written, or "date". */
function guess(sample: string, scoreIndex: number | null = null): string {
  const numbers = findNumbers(sample);
  const index = guessPuzzleIndex(sample, numbers, scoreIndex);
  return index === null ? 'date' : numbers[index]!.text;
}

describe('guessPuzzleIndex', () => {
  const folder = join(process.cwd(), 'fixtures', 'shares');
  const expected: Record<string, string> = {
    'closest2thepin-186.txt': 'date',
    'connections-1-mistake.txt': '1291',
    'contexto-24.txt': 'date',
    'contexto-gave-up.txt': 'date',
    'farflung-365.txt': '74',
    'jinxed-32000.txt': '57',
    'karman-16-mi.txt': '78',
    'krillion-295.txt': '155',
    'nyt-mini-0-34.txt': 'date',
    'paintswirl-167.txt': '21',
    'strands-no-hints.txt': '1025',
    'wordle-6-hard.txt': 'date', // no mark before the number: it could be a score
  };

  it.each(readdirSync(folder))('is right for the real result %s', (file) => {
    expect(guess(normalizeShareText(readFileSync(join(folder, file), 'utf8')))).toBe(expected[file]);
  });

  it.each([
    [CHAINLE, '126'],
    ['Quordle No. 1,042\n27', '1,042'],
    ['Tilt nº 12\n88', '12'],
    ['Daily Tiles\npuzzle 31\n88', '31'],
    ['Tiles #7\nPuzzle #7: 88', '7'], // the same number twice
    ['Tile Trail 1,310', 'date'],
    ['Tiles\n#1 in my group\n88', 'date'], // marked, but not on the title line
    ['Tiles #7 Puzzle 9\n88', 'date'], // two different ones
    ['Tiles #3/6', 'date'],
    ['Tiles Puzzle 3 of 5', 'date'],
    ['Tiles 🏆 #1\n88', 'date'],
    ['Tiles #1 234\n88', 'date'],
    ['Tiles #1:05', 'date'],
    ['Tiles #1.5', 'date'],
    ['Tiles #90%', 'date'],
    ['Tiles #12/23/2026\n88', 'date'],
    ['Tiles #99999999999999999999', 'date'],
    // Marked, but the words after the number say it's something that may never change
    ['Pixel Puzzle 5x5\nSolved in 45', 'date'],
    ['Pixel Puzzle 5×5\n88', 'date'],
    ['Jigsaw Puzzle 500 pieces\n3:20', 'date'],
    ['Mini Puzzle 2m 14s', 'date'],
    ['Daily Puzzle 45 seconds', 'date'],
    ['Tiles #3 out of 6', 'date'],
    ['Tiles #1st\n88', 'date'],
    ['Tiles rank #4 today\n88', 'date'],
    ['Tiles Puzzle 23 DEC\n88', 'date'],
    ['Tiles Puzzle 12-23\n88', 'date'],
    // Real layouts from other daily games
    ['#Worldle #1063 (22.12.2026) 3/6 (100%)', '1063'],
    ['Bandle #858 5/6\nFound: 4/6 (66.7%)', '858'],
    ['Queens #604 | 0:43', '604'],
  ])('reads %j as %s', (sample, puzzle) => {
    expect(guess(sample)).toBe(puzzle);
  });

  it('never guesses the number picked as the score', () => {
    expect(guess(CHAINLE, 0)).toBe('date');
    expect(guess(CHAINLE, 1)).toBe('126');
  });
});

describe('describeNumbers', () => {
  it('gives each number the words around it', () => {
    expect(describeAll(CHAINLE).map((n) => [n.before, n.text, n.after])).toEqual([
      ['Chainle #', '126', ' · 2,953 🔗'],
      ['Chainle #126 · ', '2,953', ' 🔗'],
      ['Beat ', '35', '% of players'],
    ]);
  });

  it('shows the line above a number that’s alone on its line', () => {
    expect(describeAll('Krillion #155 🦐\n\n295\n').map((n) => n.under)).toEqual([null, 'Krillion #155 🦐']);
    expect(describeAll('88\nTiles')[0]!.under).toBeNull();
  });

  it('cuts a long line around the number, never through an emoji', () => {
    const [number] = describeAll(`${'👨‍👩‍👧'.repeat(50)} 7 ${'🏳️‍🌈'.repeat(50)}`);
    expect(number!.before).toBe(`…${'👨‍👩‍👧'.repeat(31)} `);
    expect(number!.after).toBe(` ${'🏳️‍🌈'.repeat(31)}…`);
  });

  it('sets aside numbers from dates, links and totals', () => {
    expect(extras('Tiles 12/23/2026 · 2026-12-23')).toEqual([
      '12 date',
      '23 date',
      '2026 date',
      '2026 date',
      '12 date',
      '23 date',
    ]);
    expect(extras('Tiles · Dec 17, 2026\n17 December\nMarch on 5\nMarks 10')).toEqual([
      '17 date',
      '2026 date',
      '17 date',
    ]);
    expect(extras('https://x.example/r/7k20 karman.day/78 www.a1.com')).toEqual([
      '7 link',
      '20 link',
      '78 link',
      '1 link',
    ]);
    expect(extras('186 / 300, 3/6, 4 of 5, X/6, 9')).toEqual(['300 total', '6 total', '5 total', '6 total']);
  });

  it('covers every part of a longer time', () => {
    const notes = (sample: string) => describeAll(sample).map((n) => n.note !== null);
    expect(notes('1h 2m 3s, 4')).toEqual([true, true, true, false]);
    expect(notes('1 hour and 5 mins')).toEqual([true, true]);
    expect(notes('3 m 4 moves')).toEqual([false, false]);
  });

  it('says when a number is part of a time, or one of several alike on its line', () => {
    expect(describeAll('Solved in 2m 14s, 3 min').map((n) => n.note)).toEqual([
      'Only part of the time',
      'Only part of the time',
      null,
    ]);
    expect(describeAll('40 and 40\n40').map((n) => n.note)).toEqual([
      '1st 40 on this line',
      '2nd 40 on this line',
      null,
    ]);
  });
});

it('offers only whole numbers other than the score as the puzzle number', () => {
  const sample = 'Tiles #126 · 2,953\n35% 1:05 2.5 7';
  const numbers = findNumbers(sample);
  expect(puzzleChoices(sample, numbers, 1).map((i) => numbers[i]!.text)).toEqual(['126', '7']);
});

it('writes the next puzzle number like this one', () => {
  const next = (text: string) => nextPuzzleText(findNumbers(text)[0]!);
  expect(['126', '1,042', '999', '007', '1,999'].map(next)).toEqual(['127', '1,043', '1000', '008', '2,000']);
});

it('stays fast on hostile text', () => {
  const nasty = ['1 ', '1/', '#1', 'a.', '1m', 'Puzzle ', '12/12/', 'a-', 'Dec 1', '1 of ', '👨‍👩‍👧1'];
  const samples = nasty.map((piece) => piece.repeat(MAX_SHARE_LENGTH));
  // Every number checks its whole line again, so many numbers beside one long run is the worst case.
  samples.push('1 '.repeat(190) + '9'.repeat(MAX_SHARE_LENGTH), '1 '.repeat(199) + 'a.a'.repeat(MAX_SHARE_LENGTH));
  for (const long of samples) {
    const sample = long.slice(0, MAX_SHARE_LENGTH);
    const numbers = findNumbers(sample);
    const start = performance.now();
    describeNumbers(sample, numbers);
    guessPuzzleIndex(sample, numbers, null);
    expect(performance.now() - start).toBeLessThan(500);
  }
});
