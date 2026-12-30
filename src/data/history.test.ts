// The rules for showing a group's history (docs/design/group-history.md): who gets
// an average, who is best, the order of a game's table, and which records show.
import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from '../games/builtins';
import { addDays } from '../lib/dates';
import {
  byAverage,
  gameFinishes,
  hasOlderDays,
  minDaysForBest,
  shownRecord,
  type AverageKind,
  type Finishes,
  type GroupHistory,
  type HistoryRange,
} from './history';
import type { Member, Post } from './types';

const TODAY = '2026-12-27';
const MEMBERS: Member[] = ['Ana', 'Ben', 'Cy', 'Dee'].map((name) => ({ id: name, name }));

const gameOf = (id: string) => BUILTIN_GAMES.find((g) => g.id === id)!;
const krillion = gameOf('krillion');

type Row = [memberId: string, days: number, average: number | null, firsts?: number];

/** A history of one game, whose first day was this many days ago. */
function historyOf(rows: Row[], { range = 'recent' as HistoryRange, firstDaysAgo = 20 } = {}): GroupHistory {
  const finishes = rows.map(([memberId, days, average, firsts = 0]): Finishes => ({
    range,
    gameId: 'krillion',
    memberId,
    days,
    average,
    scoreDays: 0,
    averageScore: null,
    firsts,
    seconds: 0,
    thirds: 0,
  }));
  return { finishes, records: [], firstDays: { krillion: addDays(TODAY, -firstDaysAgo) } };
}
const rowsOf = (history: GroupHistory, range: HistoryRange = 'recent') =>
  gameFinishes(history, krillion, MEMBERS, range, 'place', TODAY);
const best = (history: GroupHistory, range?: HistoryRange) =>
  rowsOf(history, range)
    .filter((r) => r.isBest)
    .map((r) => r.member.id);

describe('averages', () => {
  it('need 3 days, and someone with fewer can’t be best', () => {
    const history = historyOf([
      ['Ana', 3, 1.5],
      ['Ben', 2, 1],
      ['Cy', 9, 2],
    ]);
    expect(rowsOf(history).map((r) => r.average)).toEqual([1.5, null, 2, null]);
    expect(rowsOf(history)[3]!.finishes).toBeUndefined();
    expect(best(history)).toEqual(['Ana']);
  });

  it('come from the range showing', () => {
    const history = historyOf([['Ana', 9, 2]]);
    history.finishes.push({ ...history.finishes[0]!, range: 'all', average: 3 });
    expect(rowsOf(history)[0]!.average).toBe(2);
    expect(rowsOf(history, 'all')[0]!.average).toBe(3);
  });
});

describe('the best', () => {
  it('is everyone level on the lowest average', () => {
    const rows: Row[] = [
      ['Ana', 6, 2],
      ['Ben', 9, 1.4],
      ['Cy', 5, 1.4],
    ];
    expect(best(historyOf(rows))).toEqual(['Ben', 'Cy']);
  });

  it('needs two people with an average', () => {
    const alone: Row[] = [
      ['Ana', 9, 1],
      ['Ben', 2, 2],
    ];
    expect(best(historyOf(alone))).toEqual([]);
    expect(best(historyOf([]))).toEqual([]);
  });

  it('needs 15 days in All time, once that covers more than 30', () => {
    const rows: Row[] = [
      ['Ana', 14, 1],
      ['Ben', 15, 2],
      ['Cy', 40, 3],
    ];
    const old = { range: 'all', firstDaysAgo: 31 } as const;
    expect(best(historyOf(rows, old), 'all')).toEqual(['Ben']);
    expect(rowsOf(historyOf(rows, old), 'all')[0]!.average).toBe(1); // still shown
    expect(best(historyOf(rows, { ...old, firstDaysAgo: 30 }), 'all')).toEqual(['Ana']);
    // The last 30 days only ever need 3.
    expect(minDaysForBest(historyOf(rows, old), 'recent', TODAY)).toBe(3);
  });

  it('goes to nobody when nobody has enough days', () => {
    const rows: Row[] = [
      ['Ana', 14, 1],
      ['Ben', 14, 2],
    ];
    expect(best(historyOf(rows, { range: 'all', firstDaysAgo: 90 }), 'all')).toEqual([]);
  });
});

it('has older days if any game does, and none when it’s empty', () => {
  const history = historyOf([], { firstDaysAgo: 3 });
  expect(hasOlderDays(history, TODAY)).toBe(false);
  history.firstDays.wordle = addDays(TODAY, -31);
  expect(hasOlderDays(history, TODAY)).toBe(true);
  expect(hasOlderDays({ finishes: [], records: [], firstDays: {} }, TODAY)).toBe(false);
});

it('sorts by average, then most wins, with people without an average last', () => {
  const history = historyOf([
    ['Ana', 2, 1, 2],
    ['Ben', 9, 2, 1],
    ['Dee', 9, 2, 3],
  ]);
  const order = () =>
    rowsOf(history)
      .sort(byAverage(krillion, 'place'))
      .map((r) => r.member.id);
  expect(order()).toEqual(['Dee', 'Ben', 'Ana', 'Cy']);
  history.finishes.push({ ...history.finishes[1]!, memberId: 'Cy', average: 1.9, firsts: 0 });
  expect(order()).toEqual(['Cy', 'Dee', 'Ben', 'Ana']);
});

describe('average scores', () => {
  const scoresOf = (gameId: string, scores: [memberId: string, scoreDays: number, averageScore: number | null][]) => {
    const finishes = scores.map(([memberId, scoreDays, averageScore]): Finishes => ({
      ...{ range: 'recent', gameId, memberId, days: 0, average: null, firsts: 0, seconds: 0, thirds: 0 },
      ...{ scoreDays, averageScore },
    }));
    const kind: AverageKind = 'score';
    const history = { finishes, records: [], firstDays: { [gameId]: addDays(TODAY, -20) } };
    const rows = gameFinishes(history, gameOf(gameId), MEMBERS, 'recent', kind, TODAY);
    return rows
      .sort(byAverage(gameOf(gameId), kind))
      .map((r) => [r.member.id, r.average, r.isBest ? 'best' : ''].join(' ').trim());
  };

  it('count their own days, and need 3', () => {
    expect(
      scoresOf('wordle', [
        ['Ana', 2, 2],
        ['Ben', 3, 4.1],
        ['Cy', 5, 3.8],
      ]),
    ).toEqual(['Cy 3.8 best', 'Ben 4.1', 'Ana', 'Dee']);
  });

  it('are best when highest, if the game’s highest score wins', () => {
    expect(
      scoresOf('krillion', [
        ['Ana', 5, 90.5],
        ['Ben', 5, 300],
        ['Cy', 5, null],
      ]),
    ).toEqual(['Ben 300 best', 'Ana 90.5', 'Cy', 'Dee']);
  });

  it('are level when they look the same', () => {
    expect(
      scoresOf('nyt-mini', [
        ['Ana', 5, 42.4],
        ['Ben', 5, 41.6],
        ['Cy', 5, 50],
      ]),
    ).toEqual(['Ana 42 best', 'Ben 42 best', 'Cy 50', 'Dee']);
  });
});

describe('records', () => {
  const recordFor = (gameId: string, scoreCount: number, holders: Post[] = []) =>
    shownRecord({ finishes: [], records: [{ gameId, scoreCount, holders }], firstDays: {} }, gameOf(gameId));

  it('need 3 finished scores', () => {
    expect(recordFor('krillion', 2)).toBeNull();
    expect(recordFor('krillion', 3)).not.toBeNull();
    expect(shownRecord({ finishes: [], records: [], firstDays: {} }, krillion)).toBeNull();
  });

  it('never show for Connections and Strands, and can for every other game', () => {
    const without = BUILTIN_GAMES.filter((g) => recordFor(g.id, 99) === null).map((g) => g.id);
    expect(without.sort()).toEqual(['connections', 'strands']);
  });

  it('still show when many people share one', () => {
    const holders = Array.from({ length: 12 }, (_, i) => ({ id: String(i) }) as Post);
    expect(recordFor('wordle', 12, holders)?.holders).toHaveLength(12);
  });
});
