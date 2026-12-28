// What the Supabase store counts for the owner's dashboard: real failures and
// posts, once each. Duplicates and refusals the app expects aren't failures.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseShare } from '../games/parseShare';
import { localDay } from '../lib/dates';
import { useSupabaseStore } from './supabaseStore';

type Answer = { data: unknown; error: { message: string; code?: string } | null };

const fake = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  insert: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  rpc: vi.fn(),
  recordEvent: vi.fn(),
  useRecordOpens: vi.fn(),
}));

vi.mock('./usage', () => ({ recordEvent: fake.recordEvent, useRecordOpens: fake.useRecordOpens }));
vi.mock('./supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      const answer = Promise.resolve(fake.tables[table]);
      const query = {
        select: () => query,
        eq: () => query,
        gte: () => query,
        insert: (row: unknown) => ({ select: () => ({ single: () => Promise.resolve(fake.insert(row)) }) }),
        update: (row: unknown) => ({ eq: () => Promise.resolve(fake.update(row)) }),
        then: answer.then.bind(answer),
      };
      return query;
    },
    storage: { from: () => ({ upload: fake.upload, remove: () => Promise.resolve({ error: null }) }) },
    rpc: fake.rpc,
  },
}));

const ok = (data: unknown): Answer => ({ data, error: null });
const failed = (message: string, code?: string): Answer => ({ data: null, error: { message, code } });

const TEXT = 'Krillion #155 🦐\n295';
const outcome = parseShare(TEXT);
if (!outcome.ok) throw new Error('The sample result should be readable');
const NEW_POST = { text: outcome.text, result: outcome.result, route: 'share' } as const;
const CODE = 'ABCDEFGHJKMN';

const answerRpc = (answer: Answer) =>
  fake.rpc.mockImplementation((name: string) => Promise.resolve(name === 'my_added_games' ? ok([]) : answer));

beforeEach(() => {
  vi.resetAllMocks();
  answerRpc(ok('new-id'));
  fake.insert.mockReturnValue(ok({ id: 'p1' }));
  fake.update.mockReturnValue(ok(null));
  fake.upload.mockResolvedValue(ok(null));
  fake.tables = {
    profiles: ok([{ id: 'me', display_name: 'Me' }]),
    groups: ok([]),
    games: ok([]),
    posts: ok([]),
    my_games: ok([]),
  };
});

type Actions = ReturnType<typeof useSupabaseStore>['actions'];

/** Runs one action in a freshly opened store. */
async function run<T>(action: (actions: Actions) => Promise<T>): Promise<T> {
  const hook = renderHook(() => useSupabaseStore('me'));
  await waitFor(() => expect(hook.result.current.state).not.toBeNull());
  let result!: T;
  await act(async () => {
    result = await action(hook.result.current.actions);
  });
  return result;
}
const counted = () => fake.recordEvent.mock.calls;

describe('posting', () => {
  it('counts a post, with its route and game and nothing else', async () => {
    expect(await run((a) => a.addPost(NEW_POST))).toEqual({ ok: true });
    expect(counted()).toEqual([['posted', { route: 'share', game: 'krillion' }]]);
  });

  it('counts a post that didn’t save', async () => {
    fake.insert.mockReturnValue(failed('Failed to fetch'));
    expect((await run((a) => a.addPost(NEW_POST))).ok).toBe(false);
    expect(counted()).toEqual([['post-failed', { route: 'share', game: 'krillion' }]]);
  });

  it('doesn’t count a duplicate the server refuses', async () => {
    fake.insert.mockReturnValue(failed('duplicate key value', '23505'));
    expect((await run((a) => a.addPost(NEW_POST))).ok).toBe(false);
    expect(counted()).toEqual([]);
  });

  it('doesn’t count a duplicate the app refuses, or send it', async () => {
    const row = { id: 'p0', member_id: 'me', game_id: 'krillion', puzzle_id: '155', value: 295, failed: false };
    const posted = { ...row, day: localDay(), text: TEXT, screenshot_path: null, posted_at: new Date().toISOString() };
    fake.tables.posts = ok([posted]);
    expect((await run((a) => a.addPost(NEW_POST))).ok).toBe(false);
    expect(fake.insert).not.toHaveBeenCalled();
    expect(counted()).toEqual([]);
  });

  it('counts a score the database calls impossible, but not an old puzzle', async () => {
    fake.insert.mockReturnValue(failed('Only today’s and yesterday’s puzzles can be posted', '23514'));
    await run((a) => a.addPost(NEW_POST));
    expect(counted()).toEqual([]);
    fake.insert.mockReturnValue(failed('That isn’t a possible score for this game', '23514'));
    await run((a) => a.addPost(NEW_POST));
    expect(counted()).toEqual([['post-failed', { route: 'share', game: 'krillion' }]]);
  });

  it('counts the post, and the screenshot that didn’t upload', async () => {
    fake.upload.mockResolvedValue(failed('too large'));
    await run((a) => a.addPost({ ...NEW_POST, screenshot: new Blob(['x']) }));
    expect(counted()).toEqual([['posted', { route: 'share', game: 'krillion' }], ['screenshot-failed']]);
  });

  it('counts a screenshot once when only linking it to the post fails', async () => {
    fake.update.mockReturnValue(failed('timeout'));
    await run((a) => a.addPost({ ...NEW_POST, screenshot: new Blob(['x']) }));
    expect(counted().filter(([event]) => event === 'screenshot-failed')).toHaveLength(1);
  });

  it('counts an unreadable result with only its route', async () => {
    await run(async (a) => a.countUnreadable('paste'));
    expect(counted()).toEqual([['unreadable', { route: 'paste' }]]);
  });
});

describe('loading', () => {
  it('counts opens, and nothing else when it works', async () => {
    await run(async () => {});
    expect(fake.useRecordOpens).toHaveBeenCalled();
    expect(counted()).toEqual([]);
  });

  it('counts a load that failed', async () => {
    fake.tables.posts = failed('timeout');
    const hook = renderHook(() => useSupabaseStore('me'));
    await waitFor(() => expect(hook.result.current.loadError).not.toBeNull());
    expect(counted()).toEqual([['load-failed']]);
  });
});

describe('groups', () => {
  it('counts creating or joining one that failed', async () => {
    answerRpc(failed('timeout'));
    expect((await run((a) => a.createGroup('Pals', []))).ok).toBe(false);
    expect((await run((a) => a.joinGroup(CODE))).ok).toBe(false);
    expect(counted()).toEqual([['group-failed'], ['group-failed']]);
  });

  it('doesn’t count ones that worked, or a wrong code', async () => {
    expect((await run((a) => a.createGroup('Pals', []))).ok).toBe(true);
    expect((await run((a) => a.joinGroup(CODE))).ok).toBe(true);
    answerRpc(ok(null));
    expect((await run((a) => a.joinGroup(CODE))).ok).toBe(false);
    expect(counted()).toEqual([]);
  });

  it.each([
    'You were removed from this group, so this invite doesn’t work for you.',
    'Too many tries. Wait an hour and try again.',
    'You can be in up to 20 groups. Leave one to join or create another.',
  ])('doesn’t count a refused join: %s', async (message) => {
    answerRpc(failed(message, 'P0001'));
    expect(await run((a) => a.joinGroup(CODE))).toEqual({ ok: false, error: message });
    expect(counted()).toEqual([]);
  });

  it('doesn’t count creating a group past the limit', async () => {
    const limit = 'You can be in up to 20 groups. Leave one to join or create another.';
    answerRpc(failed(limit, '23514'));
    expect(await run((a) => a.createGroup('Pals', []))).toEqual({ ok: false, error: limit });
    expect(counted()).toEqual([]);
  });
});
