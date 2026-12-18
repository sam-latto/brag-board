import { describe, expect, it } from 'vitest';
import { customGame, findNumbers, suggestMatchText, type CustomGameRule } from './customGame';
import { MAX_SHARE_LENGTH, parseShare } from './parseShare';

/** Runs fn and returns how long it took in ms. */
function time(fn: () => unknown): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

// Inputs shaped to trigger catastrophic backtracking in naive patterns.
const NASTY = [
  '1'.repeat(MAX_SHARE_LENGTH),
  '1:'.repeat(MAX_SHARE_LENGTH / 2),
  '1:1'.repeat(MAX_SHARE_LENGTH / 3),
  '1,'.repeat(MAX_SHARE_LENGTH / 2),
  '1,12'.repeat(MAX_SHARE_LENGTH / 4),
  '1.'.repeat(MAX_SHARE_LENGTH / 2),
  '1:00,000.'.repeat(MAX_SHARE_LENGTH / 9),
  'a1'.repeat(MAX_SHARE_LENGTH / 2),
  ' '.repeat(MAX_SHARE_LENGTH),
  '\n'.repeat(MAX_SHARE_LENGTH),
  'Wordle '.repeat(MAX_SHARE_LENGTH / 7),
  'Wordle 1' + '1,.'.repeat((MAX_SHARE_LENGTH - 8) / 3),
  'Krillion #1' + ' '.repeat(MAX_SHARE_LENGTH - 12),
  'solved the 1/1/2026 New York Times Mini Crossword in ' + '1:'.repeat(900),
];

describe('custom game rules are safe', () => {
  it.each(NASTY.map((s, i) => [i, s] as const))('findNumbers is fast on nasty input #%i', (_i, input) => {
    expect(time(() => findNumbers(input))).toBeLessThan(200);
  });

  it.each(NASTY.map((s, i) => [i, s] as const))('suggestMatchText is fast on nasty input #%i', (_i, input) => {
    expect(time(() => suggestMatchText(input))).toBeLessThan(200);
  });

  it.each(NASTY.map((s, i) => [i, s] as const))('all built-in parsers are fast on nasty input #%i', (_i, input) => {
    expect(time(() => parseShare(input))).toBeLessThan(200);
  });

  it('caps the number of tokens on a huge input', () => {
    expect(findNumbers('1 '.repeat(10_000)).length).toBe(200);
  });

  it('never treats match text as a pattern, even a catastrophic one', () => {
    const rule: CustomGameRule = {
      id: 'c',
      name: 'Evil',
      direction: 'higher',
      matchText: '(a+)+$',
      scoreIndex: 0,
      puzzleIndex: null,
    };
    const game = customGame(rule);
    const input = 'a'.repeat(MAX_SHARE_LENGTH - 1) + '!';
    expect(time(() => game.parse(input, new Date()))).toBeLessThan(50);
    expect(game.parse(input, new Date())).toBeNull();
    expect(game.parse('(a+)+$ 7', new Date())?.value).toBe(7);
  });

  it('match text that contains script stays plain data', () => {
    const rule: CustomGameRule = {
      id: 'c',
      name: '<img src=x onerror=alert(1)>',
      direction: 'higher',
      matchText: '<script>',
      scoreIndex: 0,
      puzzleIndex: null,
    };
    const game = customGame(rule);
    expect(game.name).toBe('<img src=x onerror=alert(1)>');
    expect(game.parse('<script> 42', new Date())?.value).toBe(42);
  });

  it('rejects an empty match text instead of matching everything', () => {
    const game = customGame({
      id: 'c',
      name: 'x',
      direction: 'higher',
      matchText: '',
      scoreIndex: 0,
      puzzleIndex: null,
    });
    expect(game.parse('Wordle 2,007 4/6', new Date())).toBeNull();
  });

  it('returns null for out-of-range or negative indexes', () => {
    const base: CustomGameRule = {
      id: 'c',
      name: 'x',
      direction: 'higher',
      matchText: 'Game',
      scoreIndex: 99,
      puzzleIndex: null,
    };
    expect(customGame(base).parse('Game 1 2', new Date())).toBeNull();
    expect(customGame({ ...base, scoreIndex: -1 }).parse('Game 1 2', new Date())).toBeNull();
    expect(customGame({ ...base, scoreIndex: 0, puzzleIndex: 5 }).parse('Game 1 2', new Date())).toBeNull();
  });

  it('a rule round-trips through JSON (stored as data, no functions)', () => {
    const rule: CustomGameRule = {
      id: 'c',
      name: 'Q',
      direction: 'lower',
      matchText: 'Q #',
      scoreIndex: 1,
      puzzleIndex: 0,
    };
    const stored = JSON.parse(JSON.stringify(rule)) as CustomGameRule;
    expect(stored).toEqual(rule);
    expect(Object.values(stored).some((v) => typeof v === 'function')).toBe(false);
    expect(customGame(stored).parse('Q #12 then 34', new Date())).toMatchObject({ puzzleId: '12', value: 34 });
  });
});

describe('paste-and-tap picks the same number in a new result of the same shape', () => {
  const cases: [name: string, sample: string, tapped: string, next: string, expected: number][] = [
    [
      'Quordle-like',
      'Quordle #1,042\n7️⃣ 5️⃣\nTime 1:05 total 88',
      '1:05',
      'Quordle #1,043\n6️⃣ 4️⃣\nTime 2:10 total 91',
      130,
    ],
    [
      'score on its own line',
      'Daily Thing #12\nScore: 4,321\nhttps://x.example',
      '4,321',
      'Daily Thing #13\nScore: 987\nhttps://x.example',
      987,
    ],
    ['decimal score', 'Measure #5 — 12.5 m', '12.5', 'Measure #6 — 3.75 m', 3.75],
  ];

  it.each(cases)('%s', (_name, sample, tapped, next, expected) => {
    const numbers = findNumbers(sample);
    const scoreIndex = numbers.findIndex((n) => n.text === tapped);
    expect(scoreIndex).toBeGreaterThanOrEqual(0);
    const matchText = suggestMatchText(sample);
    expect(matchText).not.toBeNull();
    const game = customGame({
      id: 'c',
      name: 'C',
      direction: 'higher',
      matchText: matchText!,
      scoreIndex,
      puzzleIndex: 0,
    });
    expect(game.parse(next, new Date())?.value).toBe(expected);
  });
});
