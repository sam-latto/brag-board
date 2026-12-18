import { describe, expect, it } from 'vitest';
import { formatPlace, rankResults, type RankInput } from './rank';

const done = (memberId: string, value: number): RankInput => ({ memberId, value, failed: false });
const fail = (memberId: string): RankInput => ({ memberId, value: null, failed: true });

function places(results: RankInput[], direction: 'higher' | 'lower') {
  return Object.fromEntries([...rankResults(results, direction)].map(([id, p]) => [id, formatPlace(p)]));
}

describe('rankResults', () => {
  it('ranks lower-is-better games', () => {
    expect(places([done('a', 4), done('b', 3), done('c', 5)], 'lower')).toEqual({ b: '1st', a: '2nd', c: '3rd' });
  });

  it('ranks higher-is-better games', () => {
    expect(places([done('a', 186), done('b', 212), done('c', 154)], 'higher')).toEqual({
      b: '1st',
      a: '2nd',
      c: '3rd',
    });
  });

  it('shares places on ties and skips the next place', () => {
    expect(places([done('a', 4), done('b', 3), done('c', 4), done('d', 5)], 'lower')).toEqual({
      b: '1st',
      a: '=2nd',
      c: '=2nd',
      d: '4th',
    });
  });

  it('ranks fails below everyone who finished', () => {
    expect(places([fail('x'), done('a', 6), done('b', 2)], 'lower')).toEqual({ b: '1st', a: '2nd', x: '3rd' });
  });

  it('ties fails with each other', () => {
    expect(places([fail('x'), fail('y'), done('a', 6)], 'lower')).toEqual({ a: '1st', x: '=2nd', y: '=2nd' });
  });

  it('marks failed placements', () => {
    expect(rankResults([fail('x')], 'lower').get('x')).toEqual({ place: 1, tied: false, failed: true });
  });

  it('gives no placement to members without a result', () => {
    expect(rankResults([], 'higher').size).toBe(0);
  });
});

describe('formatPlace', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [22, '22nd'],
    [111, '111th'],
  ])('%i -> %s', (place, text) => {
    expect(formatPlace({ place, tied: false, failed: false })).toBe(text);
  });
});
