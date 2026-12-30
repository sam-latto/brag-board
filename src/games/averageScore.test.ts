import { expect, it } from 'vitest';
import { averageDisplay } from './averageScore';
import { BUILTIN_GAMES } from './builtins';
import { customGame } from './customGame';

it.each([
  ['wordle', 3.8, '3.8/6'],
  ['wordle', 4, '4.0/6'],
  ['nyt-mini', 59.6, '1:00'],
  ['paintswirl', 167.4, '167/300'],
  ['farflung', 365.5, '366/500'],
  ['farflung', 99.96, '100/500'],
  ['karman', 25.2, '25.2 km'],
  ['connections', 0.7, '0.7'],
  ['jinxed', 31250.4, '31,250'],
])('writes an average %s score of %d as %s', (id, average, shown) => {
  const { main, suffix = '' } = averageDisplay(
    average,
    BUILTIN_GAMES.find((g) => g.id === id)!,
  );
  expect(main + suffix).toBe(shown);
});

it.each([
  [0.25, '0.3'],
  [-12.34, '-12.3'],
  [-99.96, '-100'],
  [1234.5, '1,235'],
  [1_000_000_000, '1,000,000,000'],
  [-1_000_000_000, '-1,000,000,000'],
])('writes an average of %d in a game someone added as %s', (average, shown) => {
  const game = customGame({
    id: 'c',
    name: 'Added',
    direction: 'higher',
    matchText: 'Added',
    scoreIndex: 0,
    puzzleIndex: null,
  });
  expect(averageDisplay(average, game)).toEqual({ main: shown, suffix: undefined });
});
