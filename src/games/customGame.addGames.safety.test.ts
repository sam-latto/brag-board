// Safety of the add-games helpers: the keycap-aware findNumbers regex on nasty
// input, splitAtNumbers keeping the sample intact, and custom games never
// taking over a built-in game's results.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_GAMES } from './builtins';
import {
  customGame,
  draftMatchText,
  findNumbers,
  MAX_MATCH_TEXT,
  splitAtNumbers,
  suggestGameName,
  type CustomGameRule,
} from './customGame';
import { MAX_SHARE_LENGTH, parseShare } from './parseShare';

function time(fn: () => unknown): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

const KEYCAP = '\uFE0F\u20E3';
const fill = (unit: string, tail = '') =>
  unit.repeat(Math.floor((MAX_SHARE_LENGTH - tail.length) / unit.length)) + tail;

// Shaped against the new lookbehind/lookahead: long runs that almost match and
// then fail on a keycap or digit right at the end, forcing the most backtracking.
const NASTY_KEYCAP = [
  fill('1', '\uFE0F'),
  fill('1', KEYCAP),
  '1' + fill(',111', '\uFE0F'),
  '1' + fill(',111', '1'),
  '1.' + fill('1', '\u20E3'),
  '1' + fill(':11', '\uFE0F'),
  '1' + fill(':11', '1'),
  fill('1' + KEYCAP),
  fill('1\uFE0F'),
  fill('11\u20E3'),
  fill('1,1' + KEYCAP),
  fill('1:1' + KEYCAP),
  fill('1,111.1' + KEYCAP),
  fill('9:99,999.99\uFE0F'),
  'Quordle #' + '1,0'.repeat(600) + KEYCAP,
];

describe('findNumbers with keycap skipping is fast on nasty input', () => {
  it.each(NASTY_KEYCAP.map((s, i) => [i, s] as const))('nasty keycap input #%i', (_i, input) => {
    expect(input.length).toBeLessThanOrEqual(MAX_SHARE_LENGTH + 2);
    expect(time(() => findNumbers(input))).toBeLessThan(100);
  });

  it('stays linear well past the paste limit', () => {
    // The sample box caps pastes at MAX_SHARE_LENGTH, but findNumbers itself has
    // no cap: a 50x input must still be quick.
    const huge = '1'.repeat(MAX_SHARE_LENGTH * 50) + '\uFE0F';
    expect(time(() => findNumbers(huge))).toBeLessThan(500);
  });

  it.each(NASTY_KEYCAP.map((s, i) => [i, s] as const))('a custom game parses nasty input #%i fast', (_i, input) => {
    const game = customGame({
      id: 'c',
      name: 'C',
      direction: 'higher',
      matchText: '1',
      scoreIndex: 199,
      puzzleIndex: 0,
    });
    expect(time(() => game.parse(input, new Date()))).toBeLessThan(100);
  });
});

describe('findNumbers and keycaps', () => {
  it('skips keycap digits but keeps plain numbers next to them', () => {
    expect(findNumbers(`7${KEYCAP} 5${KEYCAP} total 27`).map((n) => n.text)).toEqual(['27']);
    expect(findNumbers(`Score 12 3${KEYCAP}`).map((n) => n.text)).toEqual(['12']);
  });

  it('never splits a longer number to find a shorter one', () => {
    expect(findNumbers('Puzzle 1042\uFE0F').map((n) => n.text)).toEqual([]);
    expect(findNumbers('abc1,234,5678').map((n) => n.text)).toEqual(['1,234', '5678']);
  });

  it('caps the token count even when keycaps are mixed in', () => {
    expect(findNumbers(`1${KEYCAP} 2 `.repeat(1000)).length).toBe(200);
  });
});

describe('splitAtNumbers', () => {
  it.each([...NASTY_KEYCAP, 'Evil <img src=x onerror=alert(1)> 5', `Quordle #1,042\n7${KEYCAP}\nTime 1:05`])(
    'joins back to exactly the sample (%#)',
    (sample) => {
      const pieces = splitAtNumbers(sample, findNumbers(sample));
      expect(pieces.map((p) => p.text).join('')).toBe(sample);
      // Number pieces are only digits and separators, so a button label can't carry markup.
      for (const piece of pieces) if (piece.number !== undefined) expect(piece.text).toMatch(/^[\d,.:]+$/);
    },
  );
});

describe('draftMatchText and suggestGameName', () => {
  it('cut a long first line to what the server stores', () => {
    const long = 'A'.repeat(200) + ' 5';
    expect(draftMatchText(long)!.length).toBeLessThanOrEqual(MAX_MATCH_TEXT);
  });

  it('are fast on nasty input', () => {
    for (const input of [...NASTY_KEYCAP, 'a'.repeat(MAX_SHARE_LENGTH), '#'.repeat(MAX_SHARE_LENGTH)]) {
      expect(time(() => suggestGameName(draftMatchText(input) ?? input))).toBeLessThan(100);
    }
  });
});

describe('a custom game can’t take over a built-in game’s results', () => {
  const fixtures = join(process.cwd(), 'fixtures', 'shares');
  const shares = readdirSync(fixtures, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => [f, readFileSync(join(fixtures, f), 'utf8')] as const);

  // Custom games whose match text and name copy the built-ins.
  const impostors = BUILTIN_GAMES.map((g, i): CustomGameRule => ({
    id: `impostor-${i}`,
    name: `${g.name}\u200b`,
    direction: g.direction === 'higher' ? 'lower' : 'higher',
    matchText: g.name,
    scoreIndex: 0,
    puzzleIndex: null,
  }));
  const games = [...BUILTIN_GAMES, ...impostors.map(customGame)];

  it('has fixtures to check', () => {
    expect(shares.length).toBeGreaterThan(0);
  });

  it.each(shares)('%s still reads as its built-in game', (_file, text) => {
    const alone = parseShare(text);
    if (!alone.ok) return; // fixtures of garbled results are checked elsewhere
    const withImpostors = parseShare(text, games);
    expect(withImpostors.ok && withImpostors.result.gameId).toBe(alone.result.gameId);
  });
});
