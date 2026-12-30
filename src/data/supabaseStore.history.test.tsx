// The Supabase store's side of a group's history, against a faked client: what each
// call sends, and how the rows that come back are read.
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localDay } from '../lib/dates';
import { useSupabaseStore } from './supabaseStore';

const fake = vi.hoisted(() => ({ rpc: vi.fn(), sign: vi.fn() }));

vi.mock('./supabaseClient', () => ({
  supabase: {
    from: () => {
      const answer = Promise.resolve({ data: [], error: null });
      const query = {
        select: () => query,
        eq: () => query,
        gte: () => query,
        then: answer.then.bind(answer),
      };
      return query;
    },
    rpc: fake.rpc,
    storage: {
      from: (bucket: string) => ({
        createSignedUrls: (...args: unknown[]) => fake.sign(bucket, ...args) as unknown,
      }),
    },
  },
}));

const DAY = '2026-11-02';
const row = (id: string, changes: Record<string, unknown> = {}) => ({
  id,
  member_id: 'ben',
  game_id: 'krillion',
  puzzle_id: '155',
  day: DAY,
  value: 295,
  failed: false,
  text: 'Krillion #155 🦐\n295',
  screenshot_path: null,
  posted_at: `${DAY}T12:00:00Z`,
  ...changes,
});
const COULDNT_LOAD = { ok: false, error: expect.stringMatching(/^Couldn’t load the history/) as string };

/** Answers every database function this way, except the one each load calls. */
const answer = (data: unknown, message?: string) =>
  fake.rpc.mockImplementation((name: string) =>
    Promise.resolve(
      name === 'my_added_games' ? { data: [], error: null } : { data, error: message ? { message } : null },
    ),
  );

beforeEach(() => {
  vi.clearAllMocks();
  answer([]);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function openActions() {
  const { result } = renderHook(() => useSupabaseStore('me'));
  await waitFor(() => expect(result.current.state).not.toBeNull());
  return result.current.actions;
}

it('getGroupHistory sends the phone’s own day, and reads finishes, records and first days', async () => {
  const counts = { range: 'all', days: 6, average: 1.5, firsts: 4, seconds: 1, thirds: 0 };
  answer({
    finishes: [{ ...counts, score_days: 7, average_score: 280.5, game_id: 'krillion', member_id: 'ben' }],
    records: [{ game_id: 'krillion', score_count: 6, holders: [row('p1')] }],
    first_days: { krillion: DAY },
  });
  const loaded = await (await openActions()).getGroupHistory('g1');
  expect(fake.rpc).toHaveBeenCalledWith('group_history', { target_group: 'g1', today: localDay() });
  expect(loaded).toEqual({
    ok: true,
    history: {
      finishes: [{ ...counts, scoreDays: 7, averageScore: 280.5, gameId: 'krillion', memberId: 'ben' }],
      records: [
        {
          gameId: 'krillion',
          scoreCount: 6,
          holders: [expect.objectContaining({ id: 'p1', memberId: 'ben', day: DAY })],
        },
      ],
      firstDays: { krillion: DAY },
    },
  });
});

it('getGameDays sends the game and the day to go back from, and reads scores and fails', async () => {
  const fail = { game_id: 'wordle', puzzle_id: '1', value: null, failed: true, text: 'unreadable' };
  answer([row('p1', { value: '295' }), row('p2', fail)]);
  const loaded = await (await openActions()).getGameDays('g1', 'krillion', DAY);
  expect(fake.rpc).toHaveBeenCalledWith('group_game_days', {
    target_group: 'g1',
    target_game: 'krillion',
    before_day: DAY,
  });
  if (!loaded.ok) throw new Error(loaded.error);
  expect(loaded.posts.map((p) => p.result)).toMatchObject([
    { gameId: 'krillion', puzzleId: '155', value: 295, failed: false, display: { main: '295' } },
    { gameId: 'wordle', puzzleId: '1', value: null, failed: true, display: { main: 'X' } },
  ]);
});

describe('getDayPosts', () => {
  beforeEach(() => {
    answer([
      row('p1', { screenshot_path: 'ben/p1.jpg' }),
      row('p2', { member_id: 'cy', screenshot_path: 'cy/p2.jpg' }),
      row('p3', { member_id: 'me' }),
    ]);
  });
  const screenshots = async () => {
    const loaded = await (await openActions()).getDayPosts('g1', DAY);
    if (!loaded.ok) throw new Error(loaded.error);
    return loaded.posts.map((p) => [p.id, p.screenshotUrl]);
  };

  it('sends the group and day, and gives each post its own signed screenshot', async () => {
    // Out of order, and one that couldn't be signed.
    fake.sign.mockResolvedValue({
      data: [
        { path: 'cy/p2.jpg', signedUrl: '', error: 'Not found' },
        { path: 'ben/p1.jpg', signedUrl: 'https://x.example/p1?token=1' },
      ],
      error: null,
    });
    expect(await screenshots()).toEqual([
      ['p1', 'https://x.example/p1?token=1'],
      ['p2', undefined],
      ['p3', undefined],
    ]);
    expect(fake.rpc).toHaveBeenCalledWith('group_day', { target_group: 'g1', target_day: DAY });
    expect(fake.sign).toHaveBeenCalledWith('screenshots', ['ben/p1.jpg', 'cy/p2.jpg'], 3600);
  });

  it('still gives the posts when no screenshot can be signed', async () => {
    fake.sign.mockResolvedValue({ data: null, error: { message: 'storage is down' } });
    expect(await screenshots()).toEqual([
      ['p1', undefined],
      ['p2', undefined],
      ['p3', undefined],
    ]);
  });
});

it('says each couldn’t load, without the database’s own message', async () => {
  const actions = await openActions();
  answer(null, 'permission denied for function group_history');
  expect(await actions.getGroupHistory('g1')).toEqual(COULDNT_LOAD);
  expect(await actions.getGameDays('g1', 'krillion', DAY)).toEqual(COULDNT_LOAD);
  expect(await actions.getDayPosts('g1', DAY)).toEqual(COULDNT_LOAD);
});
