import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NAME_TAKEN, NOT_A_MEMBER } from './groupGames';
import { knownGameFor, postableGames } from './selectors';
import { sampleState } from './sampleData';
import { useSampleStore } from './sampleStore';
import type { AppState } from './types';

function setup(initial: AppState = sampleState()) {
  const hook = renderHook(() => useSampleStore(initial));
  const state = () => hook.result.current.state!;
  const actions = () => hook.result.current.actions;
  return { state, actions };
}

const QUORDLE = {
  name: 'Quordle',
  direction: 'lower' as const,
  matchText: 'Daily Quordle',
  scoreIndex: 1,
  puzzleIndex: 0,
};

const gamesOf = (state: AppState, id: string) => state.groups.find((g) => g.id === id)!.gameIds;

describe('addGroupGames', () => {
  it('adds library games to the end, skipping ones the group has and unknown ids', async () => {
    const { state, actions } = setup();
    let saved;
    await act(async () => {
      saved = await actions().addGroupGames('family', ['krillion', 'wordle', 'nope', 'krillion']);
    });
    expect(saved).toEqual({ ok: true });
    expect(gamesOf(state(), 'family')).toEqual(['wordle', 'nyt-mini', 'contexto', 'krillion']);
  });

  it('refuses a group I’m not in', async () => {
    const initial = sampleState();
    const { state, actions } = setup({
      ...initial,
      groups: initial.groups.map((g) => (g.id === 'family' ? { ...g, memberIds: ['rosa'] } : g)),
    });
    let saved;
    await act(async () => {
      saved = await actions().addGroupGames('family', ['krillion']);
    });
    expect(saved).toEqual({ ok: false, error: NOT_A_MEMBER });
    expect(gamesOf(state(), 'family')).not.toContain('krillion');
  });

  it('stops at 50 games', async () => {
    const initial = sampleState();
    const customGames = Array.from({ length: 50 }, (_, i) => ({ ...QUORDLE, id: `c${i}`, name: `Game ${i}` }));
    const { actions } = setup({
      ...initial,
      customGames,
      groups: initial.groups.map((g) => (g.id === 'family' ? { ...g, gameIds: customGames.map((c) => c.id) } : g)),
    });
    let saved;
    await act(async () => {
      saved = await actions().addGroupGames('family', ['wordle']);
    });
    expect(saved).toEqual({ ok: false, error: 'A group can have up to 50 games.' });
  });
});

describe('addCustomGame', () => {
  it('adds it to the library and the group, trimmed', async () => {
    const { state, actions } = setup();
    let saved: { ok: boolean; gameId?: string } | undefined;
    await act(async () => {
      saved = await actions().addCustomGame({ ...QUORDLE, name: '  Quordle ', matchText: ' Daily Quordle ' }, 'family');
    });
    expect(saved?.ok).toBe(true);
    expect(state().customGames).toEqual([{ ...QUORDLE, url: null, id: saved!.gameId }]);
    expect(gamesOf(state(), 'family').at(-1)).toBe(saved!.gameId);
  });

  it('with no group, adds it to the library only', async () => {
    const { state, actions } = setup();
    await act(async () => {
      await actions().addCustomGame(QUORDLE, null);
    });
    expect(state().customGames).toHaveLength(1);
    expect(gamesOf(state(), 'family')).toEqual(['wordle', 'nyt-mini', 'contexto']);
  });

  it('refuses a name the library has, whatever the capitals', async () => {
    const { state, actions } = setup();
    let saved;
    await act(async () => {
      saved = await actions().addCustomGame({ ...QUORDLE, name: 'WORDLE' }, 'family');
    });
    expect(saved).toEqual({ ok: false, error: NAME_TAKEN });
    expect(state().customGames).toEqual([]);
  });

  it.each([
    ['an empty name', { name: '  ' }],
    ['a 41-character name', { name: 'x'.repeat(41) }],
    ['one-letter match text', { matchText: 'Q' }],
    ['a score past the numbers the app reads', { scoreIndex: 200 }],
    ['a fractional score index', { scoreIndex: 1.5 }],
    ['the score and puzzle as the same number', { scoreIndex: 0, puzzleIndex: 0 }],
    ['an unknown direction', { direction: 'sideways' as 'higher' }],
  ])('refuses %s', async (_label, change) => {
    const { state, actions } = setup();
    let saved: { ok: boolean } | undefined;
    await act(async () => {
      saved = await actions().addCustomGame({ ...QUORDLE, ...change }, 'family');
    });
    expect(saved?.ok).toBe(false);
    expect(state().customGames).toEqual([]);
  });
});

describe('reading results with custom games in the library', () => {
  const broad = { ...QUORDLE, id: 'grabber', name: 'Grabber', matchText: 'Daily', scoreIndex: 0, puzzleIndex: null };
  const mine = { ...QUORDLE, id: 'quordle' };
  const sample = 'Daily Quordle 1042\nTotal 27';

  function withCustom(familyPlays: string[]): AppState {
    const initial = sampleState();
    return {
      ...initial,
      customGames: [broad, mine],
      groups: initial.groups.map((g) => (g.id === 'family' ? { ...g, gameIds: [...g.gameIds, ...familyPlays] } : g)),
    };
  }

  it('posts only read against my groups’ games, the most specific first', () => {
    expect(postableGames(withCustom([])).map((g) => g.id)).not.toContain('grabber');
    const ids = postableGames(withCustom(['grabber', 'quordle'])).map((g) => g.id);
    expect(ids.indexOf('quordle')).toBeLessThan(ids.indexOf('grabber'));
  });

  it('a broader game someone else added doesn’t block setting up a new one', () => {
    const state = { ...withCustom([]), customGames: [broad] };
    expect(knownGameFor(state, sample, 'Daily Quordle')).toBeUndefined();
    expect(knownGameFor(withCustom([]), sample, 'Daily Quordle')?.id).toBe('quordle');
    expect(knownGameFor(state, 'Krillion #155 🦐\n295', 'Krillion #')?.id).toBe('krillion');
  });
});
