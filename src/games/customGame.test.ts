import { describe, expect, it } from 'vitest';
import {
  customGame,
  draftMatchText,
  findNumbers,
  MAX_MATCH_TEXT,
  splitAtNumbers,
  suggestGameName,
  suggestMatchText,
  type CustomGameRule,
} from './customGame';
import { parseShare } from './parseShare';

const SAMPLE = 'Quordle #1,042\n7️⃣ 5️⃣\nScore: 1:05 seconds 88';

describe('findNumbers', () => {
  it('finds numbers in reading order, with times as seconds and commas removed', () => {
    expect(findNumbers('Game #1,042 took 1:05, scored 12.5').map((t) => [t.text, t.value])).toEqual([
      ['1,042', 1042],
      ['1:05', 65],
      ['12.5', 12.5],
    ]);
  });

  it('skips the digits of keycap emoji, so they stay whole', () => {
    expect(findNumbers('Quordle #1,042\n6️⃣ 5️⃣\n7\u20e3 🟥\nTotal 27').map((t) => t.text)).toEqual(['1,042', '27']);
  });

  it('stops after a reasonable number of tokens', () => {
    expect(findNumbers('1 '.repeat(1000))).toHaveLength(200);
  });
});

describe('suggestMatchText', () => {
  it('takes the first line up to its first number', () => {
    expect(suggestMatchText(SAMPLE)).toBe('Quordle #');
  });

  it('skips lines with no letters', () => {
    expect(suggestMatchText('🟩🟩\nMy Game 12')).toBe('My Game');
  });

  it('returns null when there is nothing distinctive', () => {
    expect(suggestMatchText('12 / 30')).toBeNull();
  });
});

describe('customGame', () => {
  const rule: CustomGameRule = {
    id: 'custom-quordle',
    name: 'Quordle',
    direction: 'lower',
    matchText: 'Quordle #',
    scoreIndex: 1, // "1:05": numbers are 1,042 / 1:05 / 88 (keycap emoji digits are skipped)
    puzzleIndex: 0,
  };

  it('reads a new result with the same shape as the sample', () => {
    const today = new Date(2026, 11, 17);
    const outcome = parseShare('Quordle #1,043\n6️⃣ 4️⃣\nScore: 0:58 seconds 90', [customGame(rule)], today);
    expect(outcome.ok && outcome.result).toMatchObject({
      gameId: 'custom-quordle',
      puzzleId: '1043',
      value: 58,
      display: { main: '0:58' },
    });
  });

  it('uses the posting date when the game has no puzzle number', () => {
    const game = customGame({ ...rule, puzzleIndex: null });
    expect(game.parse(SAMPLE, new Date(2026, 11, 17))?.puzzleId).toBe('2026-12-17');
  });

  it('ignores results from other games', () => {
    expect(customGame(rule).parse('Wordle 2,007 4/6', new Date())).toBeNull();
  });

  it('returns null when the result has fewer numbers than expected', () => {
    expect(customGame(rule).parse('Quordle #1043', new Date())).toBeNull();
  });

  it('treats special characters in the match text literally', () => {
    const game = customGame({ ...rule, matchText: '(.*)+ #', scoreIndex: 0, puzzleIndex: null });
    expect(game.parse('Quordle #1043', new Date())).toBeNull();
    expect(game.parse('(.*)+ #5', new Date())?.value).toBe(5);
  });

  it('labels the rule by direction', () => {
    expect(customGame(rule).ruleLabel).toBe('Lowest score');
    expect(customGame({ ...rule, direction: 'higher' }).ruleLabel).toBe('Highest score');
  });
});

describe('paste-and-tap helpers', () => {
  it('drafts match text no longer than the server stores', () => {
    expect(draftMatchText(SAMPLE)).toBe('Quordle #');
    expect(draftMatchText(`${'Long name '.repeat(10)}1`)).toHaveLength(MAX_MATCH_TEXT - 1);
    expect(draftMatchText('12 / 30')).toBeNull();
  });

  it('suggests a name without trailing symbols', () => {
    expect(suggestGameName('Quordle #')).toBe('Quordle');
    expect(suggestGameName('Daily Quordle')).toBe('Daily Quordle');
    expect(suggestGameName('Bandle 2')).toBe('Bandle 2');
  });

  it('splits a sample into text and numbers that join back exactly', () => {
    const pieces = splitAtNumbers(SAMPLE, findNumbers(SAMPLE));
    expect(pieces.map((p) => p.text).join('')).toBe(SAMPLE);
    expect(pieces.filter((p) => p.number !== undefined).map((p) => [p.number, p.text])).toEqual([
      [0, '1,042'],
      [1, '1:05'],
      [2, '88'],
    ]);
  });
});
