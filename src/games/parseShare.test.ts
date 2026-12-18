import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from './builtins';
import { MAX_SHARE_LENGTH, parseShare } from './parseShare';
import type { ParsedResult } from './types';

const TODAY = new Date(2026, 11, 17); // Dec 17, 2026

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), 'fixtures', 'shares', name), 'utf8');
}

function parsed(text: string, today = TODAY): ParsedResult {
  const outcome = parseShare(text, undefined, today);
  if (!outcome.ok) throw new Error(`Expected a result, got "${outcome.reason}"`);
  return outcome.result;
}

describe('real shared results', () => {
  it.each([
    [
      'wordle-6-hard.txt',
      {
        gameId: 'wordle',
        puzzleId: '2007',
        value: 6,
        failed: false,
        display: { main: '6', suffix: '/6*' },
        note: 'hard mode',
      },
    ],
    ['krillion-295.txt', { gameId: 'krillion', puzzleId: '155', value: 295, failed: false, display: { main: '295' } }],
    [
      'closest2thepin-186.txt',
      {
        gameId: 'closest2thepin',
        puzzleId: '2026-12-17',
        value: 186,
        failed: false,
        display: { main: '186', suffix: '/300' },
      },
    ],
    [
      'nyt-mini-0-34.txt',
      { gameId: 'nyt-mini', puzzleId: '2026-12-17', value: 34, failed: false, display: { main: '0:34' } },
    ],
    [
      'contexto-24.txt',
      { gameId: 'contexto', puzzleId: '2026-12-14', value: 24, failed: false, display: { main: '24' } },
    ],
    [
      'contexto-gave-up.txt',
      {
        gameId: 'contexto',
        puzzleId: '2026-12-17',
        value: null,
        failed: true,
        display: { main: 'Gave up', kind: 'word' },
      },
    ],
    [
      'paintswirl-167.txt',
      { gameId: 'paintswirl', puzzleId: '21', value: 167, failed: false, display: { main: '167', suffix: '/300' } },
    ],
    [
      'farflung-365.txt',
      { gameId: 'farflung', puzzleId: '74', value: 365, failed: false, display: { main: '365', suffix: ' km' } },
    ],
  ])('%s', (file, expected) => {
    expect(parsed(fixture(file))).toEqual({ note: undefined, ...expected });
  });

  it('keeps the cleaned-up text for the detail view', () => {
    const outcome = parseShare(fixture('krillion-295.txt'));
    expect(outcome.ok && outcome.text).toBe('Krillion #155 🦐\n295\n\n🦑🐟🏮⬛🐟🐟🦑');
  });
});

describe('messy pastes', () => {
  it('handles Windows line endings', () => {
    const text = fixture('krillion-295.txt').replace(/\n/g, '\r\n');
    expect(parsed(text).value).toBe(295);
  });

  it('handles extra blank lines and spaces around the result', () => {
    expect(parsed('\n\n   Wordle 1,999 3/6\n\n\n🟩🟩🟩🟩🟩\n  ').value).toBe(3);
  });

  it('finds the result inside surrounding chat text', () => {
    expect(parsed('lol beat this\nWordle 2,007 2/6\n🟩🟩🟩🟩🟩\nyour turn').value).toBe(2);
  });

  it('handles non-breaking spaces', () => {
    expect(parsed('Wordle 2,007 4/6').value).toBe(4);
  });
});

describe('Wordle', () => {
  it('reads a fail as X with no value', () => {
    expect(parsed('Wordle 2,007 X/6')).toMatchObject({
      value: null,
      failed: true,
      display: { main: 'X', suffix: '/6' },
    });
  });

  it('reads normal mode without a note', () => {
    expect(parsed('Wordle 2,007 4/6')).toMatchObject({ value: 4, note: undefined, display: { suffix: '/6' } });
  });

  it('reads puzzle numbers with a dot separator', () => {
    expect(parsed('Wordle 2.007 4/6').puzzleId).toBe('2007');
  });
});

describe('NYT Mini', () => {
  it('reads times over a minute', () => {
    expect(parsed('I solved the 12/17/2026 New York Times Mini Crossword in 1:05!')).toMatchObject({
      value: 65,
      display: { main: '1:05' },
    });
  });

  it('reads times over an hour', () => {
    expect(parsed('I solved the 12/17/2026 New York Times Mini Crossword in 1:02:03!').value).toBe(3723);
  });

  it('rejects an impossible date', () => {
    expect(parseShare('I solved the 2/30/2026 New York Times Mini Crossword in 0:34!').ok).toBe(false);
  });
});

describe('Closest2thePin', () => {
  it('puts late December results from early January in the previous year', () => {
    const text = '⛳ Closest To The Pin · Dec 31\nTotal: 200 / 300';
    expect(parsed(text, new Date(2027, 0, 1)).puzzleId).toBe('2026-12-31');
  });

  it('needs the total line', () => {
    expect(parseShare('⛳ Closest To The Pin · Dec 17\n🏈 NFL: 97').ok).toBe(false);
  });
});

describe('Contexto', () => {
  it('needs either a guess count or a give-up', () => {
    expect(parseShare('I played contexto.me 12/17/2026 and had fun.').ok).toBe(false);
  });
});

describe('rejections', () => {
  it('rejects empty text', () => {
    expect(parseShare('   \n ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('rejects text from an unknown game', () => {
    expect(parseShare('Quordle #1042 7/9')).toEqual({ ok: false, reason: 'unrecognized' });
  });

  it('rejects a garbled score', () => {
    expect(parseShare('Wordle 2,007 7/6').ok).toBe(false);
    expect(parseShare('Krillion #155 🦐\nlots').ok).toBe(false);
  });

  it('rejects text that is too long', () => {
    expect(parseShare('Wordle 2,007 4/6 ' + 'a'.repeat(MAX_SHARE_LENGTH))).toEqual({ ok: false, reason: 'too-long' });
  });
});

describe('puzzle dates', () => {
  const games = Object.fromEntries(BUILTIN_GAMES.map((g) => [g.id, g]));

  it('works out the day of a Wordle from its number', () => {
    expect(games.wordle?.puzzleDate?.('2007')).toBe('2026-12-17');
    expect(games.wordle?.puzzleDate?.('0')).toBe('2021-06-19');
  });

  it('uses the date itself for date-based games', () => {
    expect(games['nyt-mini']?.puzzleDate?.('2026-12-17')).toBe('2026-12-17');
    expect(games.contexto?.puzzleDate?.('2026-12-14')).toBe('2026-12-14');
    expect(games.closest2thepin?.puzzleDate?.('2026-12-17')).toBe('2026-12-17');
  });

  it('has no date for numbered games with no known start', () => {
    expect(games.krillion?.puzzleDate).toBeUndefined();
    expect(games.paintswirl?.puzzleDate).toBeUndefined();
    expect(games.farflung?.puzzleDate).toBeUndefined();
  });
});
