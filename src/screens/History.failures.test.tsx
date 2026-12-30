// A group's history when loading fails: each part says so and can be tried again,
// and a quiet reload that fails changes nothing. One that works drops people who left.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useMemo } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { sampleState } from '../data/sampleData';
import { StoreProvider, type Store, type StoreActions } from '../data/store';
import type { AppState } from '../data/types';
import { addDays, localDay, shortDate } from '../lib/dates';

const LOADS = ['getGroupHistory', 'getGameDays', 'getDayPosts'] as const;
type Load = (typeof LOADS)[number];
const fake = vi.hoisted(() => ({
  failing: new Set<string>(),
  calls: new Set<string>(),
  actions: null as unknown,
}));

// The sample store, with loads that fail on request.
vi.mock('../data/sampleStore', async (importOriginal) => {
  const real = await importOriginal<{ useSampleStore: (state?: AppState) => Store }>();
  const failable = <A extends unknown[], R>(name: Load, load: (...args: A) => Promise<R>) => {
    return async (...args: A) => {
      fake.calls.add(name);
      return fake.failing.has(name) ? { ok: false as const, error: 'offline' } : load(...args);
    };
  };
  function useSampleStore(state?: AppState): Store {
    const store = real.useSampleStore(state);
    const actions = useMemo<StoreActions>(
      () => ({
        ...store.actions,
        getGroupHistory: failable('getGroupHistory', store.actions.getGroupHistory),
        getGameDays: failable('getGameDays', store.actions.getGameDays),
        getDayPosts: failable('getDayPosts', store.actions.getDayPosts),
      }),
      [store.actions],
    );
    useEffect(() => {
      fake.actions = actions;
    }, [actions]);
    return { ...store, actions };
  }
  return { ...real, useSampleStore };
});

const TODAY = localDay();
const OLD_DAY = addDays(TODAY, -20);

/** Only the Family group, where Maya and Rosa both played Wordle on each of the last 20 days. */
function familyState(): AppState {
  const sample = sampleState(TODAY);
  const template = sample.posts.find((p) => p.result.gameId === 'wordle' && !p.result.failed)!;
  const posts = Array.from({ length: 20 }, (_, i) => addDays(TODAY, -1 - i)).flatMap((day) =>
    ['maya', 'rosa'].map((memberId) => ({
      ...template,
      id: `${memberId} ${day}`,
      memberId,
      day,
      text: `${memberId} ${day}`,
    })),
  );
  const family = sample.groups.find((g) => g.id === 'family')!;
  return { ...sample, groups: [{ ...family, joinedAt: {} }], posts };
}

const dayCount = () => document.querySelectorAll('.days tbody tr').length;
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
async function openWordleHistory() {
  await press('History');
  await press(/^Wordle/);
}

beforeEach(() => {
  fake.failing.clear();
  vi.stubGlobal('scrollTo', () => {});
  render(
    <StoreProvider initialState={familyState()}>
      <App />
    </StoreProvider>,
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('keeps the History heading, then Scores, in the bar while loading, loaded and failed, for the group and a game', async () => {
  const expectBar = () => {
    const heading = screen.getByRole('heading', { level: 2, name: 'History' });
    const scores = screen.getByRole('button', { name: 'Scores' });
    expect(heading.compareDocumentPosition(scores)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  };
  // Not waited for, so the history is still loading.
  fireEvent.click(screen.getByRole('button', { name: 'History' }));
  expect(screen.getByText('Loading…')).toBeInTheDocument();
  expectBar();
  await press(/^Wordle/);
  expect(screen.getByRole('table', { name: /^Average places/ })).toBeInTheDocument();
  expectBar();
  await press('Family history');
  expect(screen.getByRole('table', { name: /^Family’s history/ })).toHaveTextContent('20 wins');
  expectBar();

  await press('Scores');
  fake.failing.add('getGroupHistory');
  await press('History');
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the history');
  expectBar();

  // The same on a game's history, opened from the game's page.
  await press('Scores');
  await press(/^Wordle/);
  fireEvent.click(screen.getByRole('button', { name: 'History' }));
  expect(screen.getByText('Loading…')).toBeInTheDocument();
  expectBar();
  await act(async () => {});
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the history');
  expect(screen.getByRole('heading', { level: 1, name: 'Wordle' })).toBeInTheDocument();
  expectBar();
});

it('says the history didn’t load, and tries again; Scores still works', async () => {
  fake.failing.add('getGroupHistory');
  await press('History');
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the history');
  await press('Scores');
  expect(screen.getByRole('table', { name: /^Family scores/ })).toBeInTheDocument();
  await press('History');
  await press('Try again');
  expect(screen.getByRole('alert')).toBeInTheDocument();
  fake.failing.clear();
  await press('Try again');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('table', { name: /^Family’s history/ })).toHaveTextContent('20 wins');
});

it('says the days didn’t load but keeps the averages, and tries again', async () => {
  fake.failing.add('getGameDays');
  await openWordleHistory();
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the days');
  expect(screen.getByRole('table', { name: /^Average places/ })).toBeInTheDocument();
  fake.failing.clear();
  await press('Try again');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(dayCount()).toBe(14);
});

it('keeps the days showing when earlier ones don’t load, and tries those again', async () => {
  await openWordleHistory();
  fake.failing.add('getGameDays');
  await press('Show earlier days');
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the days');
  expect(dayCount()).toBe(14);
  fake.failing.clear();
  await press('Try again');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(dayCount()).toBe(20);
});

it('says an old day didn’t load, not that nobody played, and tries again', async () => {
  await openWordleHistory();
  await press('Show earlier days');
  fake.failing.add('getDayPosts');
  await press(shortDate(OLD_DAY));
  expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load this day');
  expect(screen.queryByText(/^Didn’t play/)).toBeNull();
  fake.failing.clear();
  await press('Try again');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(`rosa ${OLD_DAY}`)).toBeInTheDocument();
});

it('keeps everything showing when a quiet reload fails', async () => {
  await openWordleHistory();
  await press('Show earlier days');
  await press(shortDate(OLD_DAY));
  for (const load of LOADS) fake.failing.add(load);
  fake.calls.clear();
  // Any change to the app's state loads the history again.
  await act(async () => {
    await (fake.actions as StoreActions).setDisplayName('Mia');
  });
  expect(fake.calls).toEqual(new Set(LOADS));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(`rosa ${OLD_DAY}`)).toBeInTheDocument();
  await press('Wordle history');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(dayCount()).toBe(20);
  expect(screen.getByRole('table', { name: /^Average places/ })).toHaveTextContent('Mia (you)');
});

it('drops a day only someone who has just been removed played', async () => {
  cleanup();
  const state = familyState();
  const yesterday = addDays(TODAY, -1);
  // Yesterday only Tomas played.
  const posts = state.posts
    .filter((p) => p.day !== yesterday || p.memberId === 'maya')
    .map((p) => (p.day === yesterday ? { ...p, memberId: 'tomas' } : p));
  render(
    <StoreProvider initialState={{ ...state, posts, groups: [{ ...state.groups[0]!, createdBy: 'maya' }] }}>
      <App />
    </StoreProvider>,
  );
  await openWordleHistory();
  expect(screen.getByRole('button', { name: shortDate(yesterday) })).toBeInTheDocument();
  await act(async () => {
    expect(await (fake.actions as StoreActions).removeMember('family', 'tomas', false)).toEqual({ ok: true });
  });
  expect(screen.queryByRole('button', { name: shortDate(yesterday) })).toBeNull();
  expect(screen.getByRole('button', { name: shortDate(addDays(TODAY, -2)) })).toBeInTheDocument();
});
