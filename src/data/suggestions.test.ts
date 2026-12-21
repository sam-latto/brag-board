// Which suggested games the profile shows (visibleSuggestions) and the hidden list.
import { describe, expect, it } from 'vitest';
import { localDay } from '../lib/dates';
import { sampleState } from './sampleData';
import { hiddenSuggestedGames, visibleSuggestions } from './suggestions';
import type { AppState } from './types';

const TODAY = localDay();

/** Maya, in Lunch Crew (plays everything) and Family (Wordle, NYT Mini, Contexto), with no posts. */
function noPosts(): AppState {
  return { ...sampleState(TODAY), posts: [] };
}

const ids = (state: AppState, order: string[], hidden: string[] = []) =>
  visibleSuggestions(state, order, hidden).map((s) => s.game.id);

describe('visibleSuggestions', () => {
  it('keeps the store’s order', () => {
    expect(ids(noPosts(), ['krillion', 'example-strands', 'farflung'])).toEqual([
      'krillion',
      'example-strands',
      'farflung',
    ]);
  });

  it('drops hidden games', () => {
    expect(ids(noPosts(), ['krillion', 'farflung'], ['krillion'])).toEqual(['farflung']);
  });

  it('drops games I’ve posted', () => {
    const s = sampleState(TODAY); // Maya posted Wordle, NYT Mini, Krillion, Closest2thePin, Farflung, Contexto
    expect(ids(s, ['wordle', 'krillion', 'paintswirl', 'example-waffle'])).toEqual(['paintswirl', 'example-waffle']);
  });

  it('ignores other people’s posts', () => {
    const s = sampleState(TODAY);
    const othersOnly = { ...s, posts: s.posts.filter((p) => p.memberId !== 'maya') };
    expect(ids(othersOnly, ['krillion'])).toEqual(['krillion']);
  });

  it('drops games all my groups play, keeps ones only some play', () => {
    // Wordle: both groups play it. Krillion: only Lunch Crew.
    expect(ids(noPosts(), ['wordle', 'krillion', 'contexto'])).toEqual(['krillion']);
  });

  it('a group I’m not in doesn’t count', () => {
    const s = noPosts();
    // Book Club (Maya isn't in it) plays Wordle and Contexto only; still all of Maya's groups play Wordle.
    expect(ids(s, ['wordle'])).toEqual([]);
  });

  it('with no groups, keeps every known pick', () => {
    const s = { ...noPosts(), groups: [] };
    expect(ids(s, ['wordle', 'example-strands'])).toEqual(['wordle', 'example-strands']);
  });

  it('drops unknown ids, and games with no suggestion text', () => {
    const s: AppState = {
      ...noPosts(),
      customGames: [
        {
          id: 'quordle',
          name: 'Quordle',
          direction: 'lower',
          matchText: 'Daily Quordle',
          scoreIndex: 1,
          puzzleIndex: 0,
        },
      ],
    };
    expect(ids(s, ['not-a-game', '__proto__', 'quordle', 'farflung'])).toEqual(['farflung']);
  });

  it('gives each pick a safe link: the game’s own, else the pick’s', () => {
    const [strands] = visibleSuggestions(noPosts(), ['example-strands'], []);
    expect(strands?.link).toBe('https://www.nytimes.com/games/strands');
    for (const s of visibleSuggestions(noPosts(), ['krillion', 'farflung', 'paintswirl'], [])) {
      if (s.link) expect(new URL(s.link).protocol).toBe('https:');
    }
  });
});

describe('hiddenSuggestedGames', () => {
  it('names the hidden games, dropping unknown ids', () => {
    expect(hiddenSuggestedGames(noPosts(), ['krillion', 'nope', 'example-waffle']).map((g) => g.name)).toEqual([
      'Krillion',
      'Waffle',
    ]);
  });
});
