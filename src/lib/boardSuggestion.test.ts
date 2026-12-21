// The board's weekly "A game you might like" card timing, kept in localStorage.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  boardSuggestionDue,
  boardSuggestionsOn,
  CARD_EVERY_DAYS,
  closeBoardSuggestion,
  setBoardSuggestionsOn,
  takeBoardSuggestion,
} from './boardSuggestion';
import { addDays } from './dates';

const ME = 'maya';
const DAY = '2026-12-21';
const later = (n: number) => addDays(DAY, n);

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('board suggestion timing', () => {
  it('is due the first time, and shows the first game', () => {
    expect(boardSuggestionDue(ME, DAY)).toBe(true);
    expect(takeBoardSuggestion(ME, DAY, ['a', 'b'])).toBe('a');
  });

  it('shows the same game all day', () => {
    takeBoardSuggestion(ME, DAY, ['a', 'b']);
    expect(boardSuggestionDue(ME, DAY)).toBe(true);
    expect(takeBoardSuggestion(ME, DAY, ['a', 'b'])).toBe('a');
    expect(takeBoardSuggestion(ME, DAY, ['b', 'a'])).toBe('a');
  });

  it('shows at most once a week', () => {
    takeBoardSuggestion(ME, DAY, ['a', 'b']);
    for (let n = 1; n < CARD_EVERY_DAYS; n++) {
      expect(boardSuggestionDue(ME, later(n))).toBe(false);
      expect(takeBoardSuggestion(ME, later(n), ['a', 'b'])).toBeNull();
    }
    expect(CARD_EVERY_DAYS).toBe(7);
    expect(boardSuggestionDue(ME, later(7))).toBe(true);
    expect(takeBoardSuggestion(ME, later(7), ['a', 'b'])).toBe('b');
  });

  it('never repeats a game', () => {
    expect(takeBoardSuggestion(ME, DAY, ['a', 'b'])).toBe('a');
    expect(takeBoardSuggestion(ME, later(7), ['a', 'b'])).toBe('b');
    expect(takeBoardSuggestion(ME, later(14), ['a', 'b'])).toBeNull();
    expect(takeBoardSuggestion(ME, later(21), ['b', 'a', 'c'])).toBe('c');
  });

  it('if today’s game stops being suggested, shows none for the rest of the day', () => {
    expect(takeBoardSuggestion(ME, DAY, ['a', 'b'])).toBe('a');
    expect(takeBoardSuggestion(ME, DAY, ['b'])).toBeNull();
    expect(takeBoardSuggestion(ME, later(7), ['b'])).toBe('b');
  });

  it('the X hides it until next week', () => {
    takeBoardSuggestion(ME, DAY, ['a', 'b']);
    closeBoardSuggestion(ME);
    expect(boardSuggestionDue(ME, DAY)).toBe(false);
    expect(takeBoardSuggestion(ME, DAY, ['a', 'b'])).toBeNull();
    expect(boardSuggestionDue(ME, later(6))).toBe(false);
    expect(takeBoardSuggestion(ME, later(7), ['a', 'b'])).toBe('b');
  });

  it('the X with nothing shown yet does nothing', () => {
    closeBoardSuggestion(ME);
    expect(takeBoardSuggestion(ME, DAY, ['a'])).toBe('a');
  });

  it('the switch turns it off, and back on', () => {
    expect(boardSuggestionsOn(ME)).toBe(true);
    setBoardSuggestionsOn(ME, false);
    expect(boardSuggestionsOn(ME)).toBe(false);
    expect(boardSuggestionDue(ME, DAY)).toBe(false);
    expect(takeBoardSuggestion(ME, DAY, ['a'])).toBeNull();
    setBoardSuggestionsOn(ME, true);
    expect(takeBoardSuggestion(ME, DAY, ['a'])).toBe('a');
  });

  it('with nothing to show, waits a week before looking again', () => {
    expect(takeBoardSuggestion(ME, DAY, [])).toBeNull();
    expect(boardSuggestionDue(ME, DAY)).toBe(false);
    expect(boardSuggestionDue(ME, later(6))).toBe(false);
    expect(takeBoardSuggestion(ME, later(7), ['a'])).toBe('a');
  });

  it('is kept per person', () => {
    takeBoardSuggestion(ME, DAY, ['a']);
    setBoardSuggestionsOn(ME, false);
    expect(boardSuggestionsOn('jonas')).toBe(true);
    expect(takeBoardSuggestion('jonas', DAY, ['a'])).toBe('a');
  });

  it('broken or unreadable storage doesn’t throw', () => {
    localStorage.setItem(`bragboard.ideas.last.${ME}`, '{not json');
    localStorage.setItem(`bragboard.ideas.off.${ME}`, 'nope');
    expect(() => boardSuggestionDue(ME, DAY)).not.toThrow();
    expect(takeBoardSuggestion(ME, DAY, ['a'])).toBe('a');

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => boardSuggestionDue(ME, DAY)).not.toThrow();
    expect(() => takeBoardSuggestion(ME, DAY, ['a'])).not.toThrow();
    expect(() => closeBoardSuggestion(ME)).not.toThrow();
    expect(() => setBoardSuggestionsOn(ME, false)).not.toThrow();
    expect(boardSuggestionsOn(ME)).toBe(true);
  });

  it('stored values of the wrong shape don’t throw', () => {
    // A future format change or a hand-edited value: shouldn't crash the board.
    for (const bad of ['null', '42', '"x"', '[]', '{}', '{"day":"2026-12-21"}', '{"day":7,"shown":"a"}']) {
      localStorage.setItem(`bragboard.ideas.last.${ME}`, bad);
      expect(() => boardSuggestionDue(ME, DAY), bad).not.toThrow();
      expect(() => takeBoardSuggestion(ME, DAY, ['a']), bad).not.toThrow();
      expect(() => closeBoardSuggestion(ME), bad).not.toThrow();
      localStorage.clear();
    }
  });
});
