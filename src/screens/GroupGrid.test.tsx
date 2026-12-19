import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseShare } from '../games/parseShare';
import { sampleState, wordleNumber } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState, Post } from '../data/types';
import { localDay } from '../lib/dates';
import { GroupGrid } from './GroupGrid';

const TODAY = localDay();
const noop = () => {};

function post(memberId: string, text: string): Post {
  const outcome = parseShare(text);
  if (!outcome.ok) throw new Error(`did not parse: ${text}`);
  return {
    id: `${memberId}-${outcome.result.gameId}`,
    memberId,
    day: TODAY,
    postedAt: new Date().toISOString(),
    text: outcome.text,
    result: outcome.result,
  };
}

const wordle = (guesses: number | 'X') => `Wordle ${wordleNumber(TODAY).toLocaleString('en-US')} ${guesses}/6`;

/** Lunch Crew (Maya, Jonas, Priya, Leo, Ana) with only the given posts for today. */
function stateWith(posts: Post[]): AppState {
  return { ...sampleState(TODAY), posts };
}

function renderGrid(state: AppState) {
  const group = state.groups.find((g) => g.id === 'lunch-crew');
  if (!group) throw new Error('no lunch crew');
  return render(
    <StoreProvider initialState={state}>
      <GroupGrid
        group={group}
        day={TODAY}
        today={TODAY}
        onDayChange={noop}
        onGroupChange={noop}
        onOpenGame={noop}
        onOpenProfile={noop}
        onOpenGroupSettings={noop}
        onCreateOrJoin={noop}
        onPost={noop}
      />
    </StoreProvider>,
  );
}

/** The names of the members whose cell in a game's row carries the win mark. */
function winnersIn(container: HTMLElement, gameName: string): string[] {
  const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent ?? '');
  const row = [...container.querySelectorAll('tbody tr')].find((tr) =>
    (tr.querySelector('th')?.textContent ?? '').startsWith(gameName),
  );
  if (!row) throw new Error(`no row for ${gameName}`);
  return [...row.querySelectorAll('td')]
    .map((td, i) => (td.querySelector('.cell.win') ? headers[i + 1] : null))
    .filter((n): n is string => n !== null);
}

describe('grid winner mark', () => {
  it('marks only the single winner', () => {
    const { container } = renderGrid(
      stateWith([post('jonas', wordle(3)), post('priya', wordle(4)), post('ana', wordle('X'))]),
    );
    expect(winnersIn(container, 'Wordle')).toEqual(['Jonas']);
    expect(container.querySelectorAll('.cell.win')).toHaveLength(1);
  });

  it('marks every member tied for 1st', () => {
    const { container } = renderGrid(
      stateWith([post('jonas', wordle(3)), post('priya', wordle(3)), post('leo', wordle(5))]),
    );
    expect(winnersIn(container, 'Wordle')).toEqual(['Jonas', 'Priya']);
  });

  it('marks no one when everyone failed', () => {
    const { container } = renderGrid(stateWith([post('jonas', wordle('X')), post('priya', wordle('X'))]));
    expect(container.querySelectorAll('.cell.win')).toHaveLength(0);
    expect(screen.getAllByText('fail')).toHaveLength(2);
  });

  it('marks my own winning cell, under my "(you)" header', () => {
    const { container } = renderGrid(stateWith([post('maya', wordle(2)), post('jonas', wordle(3))]));
    expect(winnersIn(container, 'Wordle')).toEqual(['Maya (you)']);
    const you = container.querySelectorAll('thead th.you');
    expect(you).toHaveLength(1);
    expect(you[0]?.textContent).toBe('Maya (you)');
  });

  it('shows no letter avatars in the column headers', () => {
    const { container } = renderGrid(stateWith([]));
    expect(container.querySelector('thead .av')).toBeNull();
    const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(headers).toEqual(['Game', 'Maya (you)', 'Jonas', 'Priya', 'Leo', 'Ana']);
  });
});
