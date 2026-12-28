// The Supabase store's posting key status: it decides whether to offer the
// Shortcut, so it must never fail or hold up loading the boards.
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSupabaseStore } from './supabaseStore';

const fake = vi.hoisted(() => ({ canUse: true, key: vi.fn(), save: vi.fn() }));
vi.mock('../lib/shareMenu', async (importActual) => ({
  ...(await importActual<typeof import('../lib/shareMenu')>()),
  canUseShareMenu: () => fake.canUse,
}));
vi.mock('./supabaseClient', () => ({
  supabase: {
    from: () => {
      const answer = Promise.resolve({ data: [], error: null });
      const query = { select: () => query, eq: () => query, gte: () => query, then: answer.then.bind(answer) };
      return query;
    },
    rpc: (name: string) => {
      if (name === 'my_posting_key') return fake.key();
      if (name === 'set_posting_key') return fake.save();
      return Promise.resolve({ data: [], error: null });
    },
  },
}));

const row = (last_used_at: string | null) => ({
  data: [{ last4: '7QXM', created_at: '2026-12-28T12:00:00Z', last_used_at }],
  error: null,
});
const FAILED = { data: null, error: { message: 'down' } };

beforeEach(() => {
  fake.canUse = true;
  fake.key.mockReset().mockResolvedValue({ data: [], error: null });
  fake.save.mockReset().mockResolvedValue({ data: null, error: null });
});
afterEach(() => {
  vi.useRealTimers();
});

async function openStore() {
  const hook = renderHook(() => useSupabaseStore('me'));
  await waitFor(() => expect(hook.result.current.state).not.toBeNull());
  return hook;
}

it('loads with the boards: null with no key, or its details', async () => {
  expect((await openStore()).result.current.state?.postingKey).toBeNull();
  fake.key.mockResolvedValue(row('2026-12-28T13:00:00Z'));
  expect((await openStore()).result.current.state?.postingKey).toEqual({
    last4: '7QXM',
    createdAt: '2026-12-28T12:00:00Z',
    lastUsedAt: '2026-12-28T13:00:00Z',
  });
});

it('isn’t asked for where the Shortcut isn’t offered', async () => {
  fake.canUse = false;
  expect((await openStore()).result.current.state?.postingKey).toBeUndefined();
  expect(fake.key).not.toHaveBeenCalled();
});

it.each([
  ['an error', () => Promise.resolve(FAILED)],
  ['no connection', () => Promise.reject(new Error('offline'))],
])('still loads the boards after %s', async (_, answer) => {
  fake.key.mockImplementation(answer);
  const { state, loadError } = (await openStore()).result.current;
  expect(state?.postingKey).toBeUndefined();
  expect(loadError).toBeNull();
});

it('waits 2 seconds at most', async () => {
  vi.useFakeTimers();
  fake.key.mockReturnValue(new Promise(() => {}));
  const hook = renderHook(() => useSupabaseStore('me'));
  await act(() => vi.advanceTimersByTimeAsync(1900));
  expect(hook.result.current.state).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(hook.result.current.state).not.toBeNull();
  expect(hook.result.current.state?.postingKey).toBeUndefined();
});

it('keeps the last answer when a later check fails', async () => {
  fake.key.mockResolvedValue(row(null));
  const hook = await openStore();
  fake.key.mockResolvedValue(FAILED);
  await act(async () => void (await hook.result.current.refresh()));
  expect(hook.result.current.state?.postingKey?.last4).toBe('7QXM');
});

it('knows about a new key at once, even if checking it then fails', async () => {
  const hook = await openStore();
  fake.key.mockResolvedValue(FAILED);
  await act(async () => void (await hook.result.current.actions.setPostingKey('bb_XXXXNEW4')));
  expect(hook.result.current.state?.postingKey).toMatchObject({ last4: 'NEW4', lastUsedAt: null });
});

const keyIn = (hook: Awaited<ReturnType<typeof openStore>>) => hook.result.current.state?.postingKey;

it('uses an answer that comes after the board opened', async () => {
  vi.useFakeTimers();
  let answer!: (row: unknown) => void;
  fake.key.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const hook = renderHook(() => useSupabaseStore('me'));
  await act(() => vi.advanceTimersByTimeAsync(2100));
  await act(async () => answer(row(null)));
  expect(keyIn(hook)?.last4).toBe('7QXM');
});

it('doesn’t hold up later refreshes', async () => {
  const hook = await openStore();
  fake.key.mockReturnValue(new Promise(() => {}));
  let refreshed = false;
  await act(async () => void (await hook.result.current.refresh().then(() => (refreshed = true))));
  expect(refreshed).toBe(true);
});

it('saves a new key without waiting for the boards, so the phone can keep it at once', async () => {
  const hook = await openStore();
  fake.key.mockClear();
  await act(async () => void (await hook.result.current.actions.setPostingKey('bb_XXXXNEW4')));
  expect(fake.key).not.toHaveBeenCalled();
});

it('ignores a check from before a new key was made', async () => {
  const hook = await openStore();
  let answer!: (row: unknown) => void;
  fake.key.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await act(async () => void (await hook.result.current.refresh()));
  await act(async () => void (await hook.result.current.actions.setPostingKey('bb_XXXXNEW4')));
  await act(async () => answer(row('2026-12-28T13:00:00Z')));
  expect(keyIn(hook)).toMatchObject({ last4: 'NEW4', lastUsedAt: null });
});

it('shares what the setup page finds out, without remaking the actions', async () => {
  const hook = await openStore();
  const { actions } = hook.result.current;
  fake.key.mockResolvedValue(row('2026-12-28T13:00:00Z'));
  await act(async () => void (await actions.getPostingKey()));
  expect(keyIn(hook)?.lastUsedAt).toBe('2026-12-28T13:00:00Z');
  // The setup page checks again whenever the actions change, so this must not change them.
  expect(hook.result.current.actions).toBe(actions);
});

it('keeps only the last 4 characters of a new key in the state', async () => {
  const hook = await openStore();
  const key = 'bb_0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  await act(async () => void (await hook.result.current.actions.setPostingKey(key)));
  expect(fake.save).toHaveBeenCalledOnce();
  expect(JSON.stringify(hook.result.current.state)).not.toContain(key.slice(0, -4));
  expect(keyIn(hook)?.last4).toBe('WXYZ');
});

it('keeps the old status when a new key can’t be saved', async () => {
  fake.key.mockResolvedValue(row('2026-12-28T13:00:00Z'));
  const hook = await openStore();
  fake.save.mockResolvedValue(FAILED);
  await act(async () => {
    expect(await hook.result.current.actions.setPostingKey('bb_XXXXNEW4')).toMatchObject({ ok: false });
  });
  expect(keyIn(hook)).toMatchObject({ last4: '7QXM', lastUsedAt: '2026-12-28T13:00:00Z' });
});
