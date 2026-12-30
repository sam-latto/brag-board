// A group's history through the whole app: getting in and out, the days, and what
// the rules in docs/design/group-history.md show.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { StoreProvider } from '../data/store';
import type { AppState, Post } from '../data/types';
import { addDays, localDay, monthAndDay, shortDate } from '../lib/dates';

const TODAY = localDay();
const ago = (days: number) => addDays(TODAY, -days);
/** 1 to `last`. */
const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1);

function post(memberId: string, gameId: string, daysAgo: number, value: number | null, main?: string): Post {
  return {
    id: `${memberId}-${gameId}-${daysAgo}`,
    memberId,
    day: ago(daysAgo),
    postedAt: `${ago(daysAgo)}T12:00:00Z`,
    text: `${memberId} shared this ${daysAgo} days ago`,
    result: {
      gameId,
      puzzleId: String(daysAgo),
      value,
      failed: value === null,
      display: { main: main ?? (value === null ? 'X' : String(value)) },
    },
  };
}

/** Maya (you), Ben and Cy, or whoever is given, in one group. */
function stateWith(posts: Post[], people = ['Maya', 'Ben', 'Cy']): AppState {
  const members = people.map((name) => ({ id: name.toLowerCase(), name }));
  const memberIds = members.map((m) => m.id);
  return {
    currentMemberId: 'maya',
    members,
    groups: [{ id: 'crew', name: 'Crew', inviteCode: '7KQ2-M9XD-4HPT', memberIds, gameIds: ['krillion', 'wordle'] }],
    customGames: [],
    addedGameIds: [],
    myGameIds: [],
    posts,
  };
}

/** Ben beats Maya every day for 20 days, and twice long before that, once with the record. */
const LONG_HISTORY = [
  ...[...upTo(20), 35].flatMap((d) => [post('maya', 'krillion', d, 100), post('ben', 'krillion', d, 200)]),
  post('maya', 'krillion', 40, 150),
  post('ben', 'krillion', 40, 900),
];

const scrollTo = vi.fn();
beforeEach(() => {
  scrollTo.mockClear();
  vi.stubGlobal('scrollTo', scrollTo);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const open = (state: AppState) =>
  render(
    <StoreProvider initialState={state}>
      <App />
    </StoreProvider>,
  );
/** Clicks, and waits for whatever that loads. */
const click = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element);
  });
const press = (name: string | RegExp) => click(screen.getByRole('button', { name }));

const board = () => screen.queryByRole('table', { name: /^Crew scores for/ });
const averages = () => screen.getByRole('table', { name: /^Crew’s history/ });
const dayTable = () => screen.getByRole('table', { name: /scores and places by day/ });
const headings = (table: HTMLElement, role: 'rowheader' | 'columnheader') =>
  within(table)
    .getAllByRole(role)
    .map((th) => th.textContent);
const days = () => headings(dayTable(), 'rowheader');
const dates = (daysAgo: number[]) => daysAgo.map((d) => shortDate(ago(d)));
/** What a table's row says in each cell, by the start of its heading. */
function cells(table: HTMLElement, row: string) {
  const header = within(table)
    .getAllByRole('rowheader')
    .find((th) => th.textContent?.startsWith(row));
  return within(header!.closest('tr')!)
    .getAllByRole('cell')
    .map((td) => td.textContent);
}
const NOT_PLAYED = '—didn’t play';
const NO_AVERAGE = '—no average yet';

describe('getting in and out', () => {
  it('opens from the board, and Scores goes back to it', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    expect(averages()).toBeInTheDocument();
    expect(board()).toBeNull();
    await press('Scores');
    expect(board()).toBeInTheDocument();
  });

  it('works in a group with no games left', async () => {
    const state = stateWith(LONG_HISTORY);
    open({ ...state, groups: state.groups.map((g) => ({ ...g, gameIds: [] })) });
    expect(within(board()!).queryAllByRole('rowheader')).toEqual([]);
    await press('History');
    expect(screen.getByRole('heading', { name: 'No history yet' })).toBeInTheDocument();
    await press('Scores');
    expect(board()).toBeInTheDocument();
  });

  it('opens a game’s history from its page, and Scores goes back to the day it was on', async () => {
    open(stateWith(LONG_HISTORY));
    await press(/^Previous day/);
    await press(/^Krillion/);
    await press('History');
    expect(dayTable()).toBeInTheDocument();
    await press('Scores');
    expect(screen.getByRole('list', { name: /^Krillion results/ })).toBeInTheDocument();
    expect(screen.getByText('Yesterday')).toBeInTheDocument();
    // From the whole group's history it's the board, even after coming from a game.
    await press('History');
    await press('Crew history');
    await press('Scores');
    expect(board()).toBeInTheDocument();
  });

  it('keeps the range between the group, its games and the scores', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    // It starts on all time.
    expect(screen.getByText('All time')).toBeInTheDocument();
    expect(cells(averages(), 'Krillion')).toEqual(['2.00 wins', '1.0, best22 wins', NOT_PLAYED]);
    await press('See last 30 days');
    expect(cells(averages(), 'Krillion')).toEqual(['2.00 wins', '1.0, best20 wins', NOT_PLAYED]);
    await press(/^Krillion/);
    expect(screen.getByText('Last 30 days')).toBeInTheDocument();
    await press('Scores');
    await press('History');
    expect(screen.getByText('Last 30 days')).toBeInTheDocument();
    // And back to all time, from the game's page.
    await click(screen.getAllByRole('button', { name: 'See all time' })[0]!);
    expect(screen.getByText('All time')).toBeInTheDocument();
    await press('Crew history');
    expect(screen.getByText('All time')).toBeInTheDocument();
    expect(cells(averages(), 'Krillion')).toEqual(['2.00 wins', '1.0, best22 wins', NOT_PLAYED]);
    await press('Scores');
    await press('History');
    expect(screen.getByText('All time')).toBeInTheDocument();
  });
});

describe('a game’s days', () => {
  it('come 14 at a time to the very first, and can be cut to the last 30', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    await press(/^Krillion/);
    expect(days()).toEqual(dates(upTo(14)));
    await press('Show earlier days');
    expect(days()).toEqual(dates([...upTo(20), 35, 40]));
    expect(screen.queryByRole('button', { name: /See all time|Show earlier days/ })).toBeNull();
    await press('See last 30 days');
    expect(days()).toEqual(dates(upTo(20)));
  });

  it('come 14 at a time to the end of the 30 days, then all time', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    await press('See last 30 days');
    await press(/^Krillion/);
    expect(days()).toEqual(dates(upTo(14)));
    await press('Show earlier days');
    expect(days()).toEqual(dates(upTo(20)));
    expect(screen.queryByRole('button', { name: 'Show earlier days' })).toBeNull();
    // One in the bar at the top, and one where the days end.
    await click(screen.getAllByRole('button', { name: 'See all time' })[1]!);
    expect(days()).toEqual(dates([...upTo(20), 35, 40]));
    expect(screen.queryByRole('button', { name: /See all time|Show earlier days/ })).toBeNull();
  });

  it('open that day’s full results, and Back returns to the same spot', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    await press(/^Krillion/);
    await press('Show earlier days');
    vi.stubGlobal('scrollY', 640);
    await press(shortDate(ago(2)));
    expect(screen.getByText('ben shared this 2 days ago')).toBeInTheDocument();
    expect(document.body).toHaveTextContent(/Add a screen/); // a recent score of yours can still get one
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    await press('Krillion history');
    expect(days()).toHaveLength(22);
    expect(scrollTo).toHaveBeenLastCalledWith(0, 640);
  });

  it('have no winner when only one person played or everyone failed', async () => {
    const posts = [
      post('maya', 'wordle', 1, 3),
      post('ben', 'wordle', 1, 4),
      post('maya', 'wordle', 2, 3),
      post('maya', 'wordle', 3, null),
      post('ben', 'wordle', 3, null),
    ];
    const { container } = open(stateWith(posts));
    await press('History');
    await press(/^Wordle/);
    expect(cells(dayTable(), shortDate(ago(1)))).toEqual(['31st', '42nd', NOT_PLAYED]);
    expect(cells(dayTable(), shortDate(ago(2)))).toEqual(['3only one', NOT_PLAYED, NOT_PLAYED]);
    expect(cells(dayTable(), shortDate(ago(3)))).toEqual(['Xfail', 'Xfail', NOT_PLAYED]);
    // The wash that marks a win: only on the day with a real winner.
    expect(container.querySelectorAll('.days .win')).toHaveLength(1);
  });
});

describe('a record', () => {
  it('opens its day however old, without a way to add a screenshot', async () => {
    open(stateWith(LONG_HISTORY));
    await press('History');
    await press('See last 30 days');
    await press('KrillionRecord900 Ben');
    await press(new RegExp(`^Record, set by Ben on ${monthAndDay(ago(40))}`));
    expect(screen.getByText('ben shared this 40 days ago')).toBeInTheDocument();
    expect(screen.getByText('maya shared this 40 days ago')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/Add a screen/);
    // It's the first day there is, and the days after can be stepped to.
    expect(screen.getByRole('button', { name: 'Previous day (not available)' })).toBeDisabled();
    await press(/^Next day/);
    expect(screen.getByText(/^Didn’t play/).closest('p')).toHaveTextContent('Maya, Ben, Cy');
    await press('Krillion history');
    expect(dayTable()).toBeInTheDocument();
  });

  it('names everyone who shares it on the game’s page', async () => {
    const people = ['Maya', 'Benedict', 'Cyrus'];
    open(
      stateWith(
        [post('benedict', 'krillion', 9, 5), post('maya', 'krillion', 8, 5), post('cyrus', 'krillion', 7, 5)],
        people,
      ),
    );
    await press('History');
    await press('KrillionRecord5 Benedict +2');
    expect(screen.getByRole('button', { name: /^Record, set by Benedict/ })).toHaveTextContent(
      'Equalled by Maya, Cyrus',
    );
  });
});

it('a new group has no history until tomorrow', async () => {
  open(stateWith([post('maya', 'krillion', 0, 100), post('ben', 'krillion', 0, 90)]));
  await press('History');
  expect(screen.getByRole('heading', { name: 'No history yet' })).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByRole('button', { name: /See all time|See last 30 days/ })).toBeNull();
  await press('Scores');
  await press(/^Krillion/);
  await press('History');
  expect(screen.getByRole('heading', { name: 'No history yet' })).toBeInTheDocument();
});

it('switches between average places and scores, and keeps the choice on a game’s page', async () => {
  const wordle = upTo(3).flatMap((d) => [post('maya', 'wordle', d, 3), post('ben', 'wordle', d, d === 1 ? null : 5)]);
  // Cy's days alone have no place, but do have a score.
  const alone = upTo(6)
    .slice(3)
    .map((d) => post('cy', 'wordle', d, 4));
  open(stateWith([...LONG_HISTORY, ...wordle, ...alone]));
  await press('History');
  // In all time, 3 days are too few to be marked best.
  expect(cells(averages(), 'Wordle')).toEqual(['1.03 wins', '2.00 wins', NO_AVERAGE]);
  await press('See last 30 days');
  expect(screen.getByRole('button', { name: 'Average place' })).toHaveAttribute('aria-pressed', 'true');
  expect(cells(averages(), 'Wordle')).toEqual(['1.0, best3 wins', '2.00 wins', NO_AVERAGE]);
  await press('Average score');
  expect(screen.getByRole('button', { name: 'Average score' })).toHaveAttribute('aria-pressed', 'true');
  // Ben's fail leaves him two scores, which is too few.
  expect(cells(averages(), 'Wordle')).toEqual(['3.0/6, best3 wins', NO_AVERAGE, '4.0/60 wins']);
  expect(cells(averages(), 'Krillion')).toEqual(['1000 wins', '200, best20 wins', NOT_PLAYED]);
  await press(/^Krillion/);
  const table = screen.getByRole('table', { name: /^Average scores, best first/ });
  expect(headings(table, 'columnheader')[1]).toBe('Average score');
  expect(headings(table, 'rowheader')).toEqual(['Ben', 'Maya (you)', 'Cy']);
  await press('Average place');
  expect(screen.getByRole('table', { name: /^Average places, best first/ })).toBeInTheDocument();
});

it('writes average scores as times in an added game scored by time', async () => {
  const dash = (memberId: string, seconds: number, main: string) =>
    upTo(3).map((d) => post(memberId, 'dash', d, seconds, main));
  const state = stateWith([...dash('maya', 65, '1:05'), ...dash('ben', 80, '1:20')]);
  state.groups[0]!.gameIds = ['dash'];
  state.customGames = [
    { id: 'dash', name: 'Dash', direction: 'lower', matchText: 'Dash #', scoreIndex: 1, puzzleIndex: 0 },
  ];
  open(state);
  await press('History');
  await press('Average score');
  expect(cells(averages(), 'Dash')).toEqual(['1:05, best3 wins', '1:200 wins', NOT_PLAYED]);
  await press(/^Dash/);
  const table = screen.getByRole('table', { name: /^Average scores, best first/ });
  expect(cells(table, 'Ben')[0]).toBe('1:20');
});

it('shows a dash until 3 days count, with no count of days', async () => {
  const daysOfKrillion = (count: number) =>
    upTo(count).flatMap((day) => [post('maya', 'krillion', day, 100), post('ben', 'krillion', day, 90)]);
  const { unmount } = open(stateWith([...daysOfKrillion(2), post('cy', 'wordle', 1, 4)]));
  await press('History');
  expect(cells(averages(), 'Krillion')).toEqual([NO_AVERAGE, NO_AVERAGE, NOT_PLAYED]);
  expect(cells(averages(), 'Wordle')).toEqual([NOT_PLAYED, NOT_PLAYED, NO_AVERAGE]);
  expect(document.body).toHaveTextContent('Averages need 3 days.');
  unmount();
  open(stateWith(daysOfKrillion(3)));
  await press('History');
  expect(cells(averages(), 'Krillion')).toEqual(['1.0, best3 wins', '2.00 wins', NOT_PLAYED]);
});

it.each([
  [2, ['Name', 'Average place', '1st', '2nd']],
  [3, ['Name', 'Average place', '1st', '2nd', '3rd']],
])('a group of %i has the right columns, best average first', async (size, columns) => {
  open(stateWith(LONG_HISTORY, ['Maya', 'Ben', 'Cy'].slice(0, size)));
  await press('History');
  await press(/^Krillion/);
  const table = screen.getByRole('table', { name: /^Average places, best first/ });
  expect(headings(table, 'columnheader')).toEqual(columns);
  expect(headings(table, 'rowheader').slice(0, 2)).toEqual(['Ben', 'Maya (you)']);
});

it('shows hostile names and shared text as plain text', async () => {
  const evil = (n: number) => `<img src=x onerror="alert(${n})"><script>${n}</script>`;
  const shared = `${evil(1)}<a href="javascript:alert(1)">play</a>`;
  const record = { ...post('ben', 'krillion', 25, 900, evil(2)), text: shared };
  const state = stateWith([
    post('maya', 'krillion', 40, 100),
    record,
    ...upTo(3).map((d) => post('ben', 'krillion', d, 300)),
  ]);
  state.members[1]!.name = evil(3);
  state.groups[0]!.name = evil(4);
  // Late enough for the note about when his scores count from, early enough that they all do.
  state.groups[0]!.joinedAt = { ben: `${ago(20)}T12:00:00Z` };
  const { baseElement } = open(state);
  const expectPlain = (...shown: string[]) => {
    for (const text of shown) expect(baseElement.textContent).toContain(text);
    expect(baseElement.querySelector('img, script, a[href^="javascript"], [onerror]')).toBeNull();
  };
  await press('History');
  expectPlain(evil(2), evil(3), evil(4));
  await press(/^Krillion/);
  expectPlain(`set by ${evil(3)}`, evil(2), `${evil(4)} history`, `${evil(3)} joined`);
  await press(/^Record, set by/);
  expectPlain(shared, evil(2), evil(3));
});
