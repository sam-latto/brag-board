// Custom games are in one shared library, which every client loads. A game some
// stranger added (in a group you aren't in, or library-only) must not decide how
// your result is read, or it can take over another game's results.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CustomGameRule } from '../games/customGame';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState } from '../data/types';
import { PostScoreSheet } from './PostScoreSheet';

// A broad rule a stranger added first (older games are read first).
const GRABBER: CustomGameRule = {
  id: 'grabber',
  name: 'Grabber',
  direction: 'higher',
  matchText: 'Daily',
  scoreIndex: 0,
  puzzleIndex: null,
};
// The game Maya's family group actually plays, added later.
const QUORDLE: CustomGameRule = {
  id: 'quordle',
  name: 'Quordle',
  direction: 'lower',
  matchText: 'Daily Quordle',
  scoreIndex: 1,
  puzzleIndex: 0,
};

function stateWithStrangerGame(): AppState {
  const state = sampleState();
  return {
    ...state,
    customGames: [GRABBER, QUORDLE],
    groups: state.groups.map((g) => (g.id === 'family' ? { ...g, gameIds: [...g.gameIds, 'quordle'] } : g)),
  };
}

function renderSheet(state: AppState) {
  render(
    <StoreProvider initialState={state}>
      <PostScoreSheet initialText="" onClose={vi.fn()} />
    </StoreProvider>,
  );
  fireEvent.change(screen.getByLabelText('Your shared result'), {
    target: { value: 'Daily Quordle 1042\n🟩🟩🟩🟩\nTotal 27' },
  });
}

describe('posting with custom games in the shared library', () => {
  it('Maya isn’t in any group that plays Grabber', () => {
    const state = stateWithStrangerGame();
    const mine = state.groups.filter((g) => g.memberIds.includes(state.currentMemberId));
    expect(mine.some((g) => g.gameIds.includes('grabber'))).toBe(false);
  });

  it('reads the result as the game her group plays, not a stranger’s broader one', () => {
    renderSheet(stateWithStrangerGame());
    expect(screen.queryByText('Grabber')).toBeNull();
    expect(screen.getByText('Quordle')).toBeInTheDocument();
  });

  it('a stranger’s rule copying a built-in game never claims that game’s result', () => {
    const impostor: CustomGameRule = { ...GRABBER, id: 'impostor', name: 'Wordle\u200b', matchText: 'Wordle' };
    const state = { ...sampleState(), customGames: [impostor] };
    render(
      <StoreProvider initialState={state}>
        <PostScoreSheet initialText="" onClose={vi.fn()} />
      </StoreProvider>,
    );
    fireEvent.change(screen.getByLabelText('Your shared result'), {
      target: { value: 'Wordle 1,642 4/6\n\n⬛🟨⬛⬛⬛\n🟩🟩🟩🟩🟩' },
    });
    expect(screen.queryByText('Wordle\u200b')).toBeNull();
  });
});
