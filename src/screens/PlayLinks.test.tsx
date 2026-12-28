import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState } from '../data/types';
import type { CustomGameRule } from '../games/customGame';
import { addDays, localDay } from '../lib/dates';
import { GameDetail } from './GameDetail';
import { GroupGrid } from './GroupGrid';

const TODAY = localDay();
const noop = () => {};

const quordle: CustomGameRule = {
  id: 'quordle',
  name: 'Quordle',
  direction: 'lower',
  matchText: 'Daily Quordle',
  scoreIndex: 1,
  puzzleIndex: 0,
};

/** Lunch Crew with no posts, plus a custom game with no link. */
function emptyState(): AppState {
  const base = sampleState(TODAY);
  return {
    ...base,
    posts: [],
    customGames: [quordle],
    groups: base.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, gameIds: [...g.gameIds, quordle.id] } : g)),
  };
}

function lunchCrew(state: AppState) {
  const group = state.groups.find((g) => g.id === 'lunch-crew');
  if (!group) throw new Error('no lunch crew');
  return group;
}

function renderGrid(
  state: AppState,
  opts: { day?: string; onOpenGame?: (id: string) => void; onPost?: () => void } = {},
) {
  return render(
    <StoreProvider initialState={state}>
      <GroupGrid
        group={lunchCrew(state)}
        day={opts.day ?? TODAY}
        today={TODAY}
        onDayChange={noop}
        onGroupChange={noop}
        onOpenGame={opts.onOpenGame ?? noop}
        onOpenProfile={noop}
        onOpenGroupSettings={noop}
        onOpenHistory={() => {}}
        onCreateOrJoin={noop}
        onOpenMyGames={() => {}}
        onPost={opts.onPost ?? noop}
      />
    </StoreProvider>,
  );
}

function renderDetail(state: AppState, gameId: string) {
  return render(
    <StoreProvider initialState={state}>
      <GameDetail
        group={lunchCrew(state)}
        gameId={gameId}
        day={TODAY}
        today={TODAY}
        onDayChange={noop}
        onGameChange={noop}
        onBack={noop}
        backLabel="Back"
        onHistory={() => {}}
      />
    </StoreProvider>,
  );
}

/** My own (first) cell in a game's row. */
function myCell(gameName: string): HTMLElement {
  const header = screen.getAllByRole('rowheader').find((th) => th.textContent?.startsWith(gameName));
  if (!header) throw new Error(`no row for ${gameName}`);
  const row = header.closest('tr') as HTMLElement;
  return within(row).getAllByRole('cell')[0]!;
}

describe('grid Play link', () => {
  it('my empty cell today is a Play link that opens the game in a new tab, safely', () => {
    renderGrid(emptyState());
    const link = within(myCell('Wordle')).getByRole('link', { name: 'Play Wordle, opens outside Brag Board' });
    expect(link).toHaveTextContent('Play');
    expect(link).toHaveAttribute('href', 'https://www.nytimes.com/games/wordle');
    expect(link).toHaveAttribute('target', '_blank');
    const rel = (link.getAttribute('rel') ?? '').split(/\s+/);
    expect(rel).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
    expect(within(myCell('Wordle')).queryByRole('button')).toBeNull();
  });

  it('every built-in game row offers Play, with an https link', () => {
    const { container } = renderGrid(emptyState());
    const links = [...container.querySelectorAll('tbody a')];
    expect(links).toHaveLength(7);
    for (const a of links) expect(a.getAttribute('href')).toMatch(/^https:\/\//);
  });

  it('tapping Play does not open the game detail or the post sheet', () => {
    const onOpenGame = vi.fn();
    const onPost = vi.fn();
    renderGrid(emptyState(), { onOpenGame, onPost });
    fireEvent.click(within(myCell('Contexto')).getByRole('link'));
    expect(onOpenGame).not.toHaveBeenCalled();
    expect(onPost).not.toHaveBeenCalled();
  });

  it('tapping elsewhere on the row still opens the detail', () => {
    const onOpenGame = vi.fn();
    renderGrid(emptyState(), { onOpenGame });
    fireEvent.click(screen.getAllByRole('rowheader').find((th) => th.textContent?.startsWith('Contexto'))!);
    expect(onOpenGame).toHaveBeenCalledWith('contexto');
  });

  it('a custom game with no link says "Post", which opens the post sheet and not the detail', () => {
    const onOpenGame = vi.fn();
    const onPost = vi.fn();
    renderGrid(emptyState(), { onOpenGame, onPost });
    const cell = myCell('Quordle');
    expect(within(cell).queryByRole('link')).toBeNull();
    const post = within(cell).getByRole('button', { name: 'Post your Quordle score' });
    expect(post).toHaveTextContent('Post');
    fireEvent.click(post);
    expect(onPost).toHaveBeenCalledTimes(1);
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  it('other members and past days get no Play link', () => {
    const { container } = renderGrid(emptyState(), { day: addDays(TODAY, -1) });
    expect(container.querySelectorAll('tbody a')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Post your/ })).toBeNull();
  });
});

describe('game detail Play link', () => {
  it('has a "Play Wordle" link in the header, opening the game safely', () => {
    renderDetail(emptyState(), 'wordle');
    const link = screen.getByRole('link', { name: 'Play Wordle, opens outside Brag Board' });
    expect(link).toHaveTextContent('Play Wordle');
    expect(link).toHaveAttribute('href', 'https://www.nytimes.com/games/wordle');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel') ?? '').toMatch(/\bnoopener\b/);
    expect(link.getAttribute('rel') ?? '').toMatch(/\bnoreferrer\b/);
    expect(link.closest('header')).not.toBeNull();
  });

  it('a custom game has no Play link', () => {
    const { container } = renderDetail(emptyState(), 'quordle');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Quordle');
    expect(container.querySelector('header a')).toBeNull();
    expect(screen.queryByRole('link', { name: /^Play / })).toBeNull();
  });
});
