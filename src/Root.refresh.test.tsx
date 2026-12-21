// Root's loading screen, error screen and "couldn't refresh" banner, with the real
// useRefreshingState behind a faked Supabase store whose loads the test answers by hand.
// Also checks that switching accounts never shows the old account's data.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Root } from './Root';

interface Pending {
  userId: string;
  resolve: (label: string) => void;
  reject: (e: Error) => void;
}

const fake = vi.hoisted(() => ({
  userId: 'alice' as string | null,
  pending: [] as Pending[],
}));

// Non-null, so StoreProvider picks the Supabase store.
vi.mock('./data/supabaseClient', () => ({ supabase: {} }));
vi.mock('./data/auth', () => ({
  useAuth: () => ({ mode: 'supabase', ready: true, userId: fake.userId, signUp: vi.fn() }),
}));
vi.mock('./data/supabaseStore', async () => {
  const { useCallback } = await import('react');
  const { useRefreshingState } = await import('./data/refreshingState');
  return {
    useSupabaseStore(userId: string) {
      const loadAll = useCallback(
        () =>
          new Promise<{ label: string }>((resolve, reject) => {
            fake.pending.push({ userId, resolve: (label) => resolve({ label: `${userId}: ${label}` }), reject });
          }),
        [userId],
      );
      const { state, loadError, reload } = useRefreshingState(loadAll, 'Couldn’t load your groups.');
      return { state, loadError, actions: {}, refresh: reload };
    },
  };
});
// Stands in for the app: shows whose data is loaded, and a "post" that reloads like the real actions do.
vi.mock('./App', async () => {
  const { useAppState, useStoreStatus } = await import('./data/store');
  return {
    App() {
      const state = useAppState() as unknown as { label: string };
      const { refresh } = useStoreStatus();
      return (
        <main>
          <p data-testid="shown">{state.label}</p>
          <button type="button" onClick={() => void refresh()}>
            Post
          </button>
        </main>
      );
    },
  };
});

const FAILED = 'Couldn’t load your groups.';
const BANNER = /Saved, but couldn’t refresh/;

async function settle(i: number, result: string | Error) {
  await act(async () => {
    const load = fake.pending[i];
    if (!load) throw new Error(`load ${i} hasn’t started`);
    if (result instanceof Error) load.reject(result);
    else load.resolve(result);
  });
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
}

function comeBack() {
  act(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

const renderRoot = () => render(<Root initialShare={null} initialJoin={null} />);
const shown = () => screen.queryByTestId('shown')?.textContent ?? null;
const banner = () => screen.queryByText(BANNER);

beforeEach(() => {
  fake.userId = 'alice';
  fake.pending = [];
});
afterEach(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

describe('Root while loading and refreshing', () => {
  it('says it’s loading, then shows the app', async () => {
    renderRoot();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your groups…');
    expect(shown()).toBeNull();
    await settle(0, 'first');
    expect(shown()).toBe('alice: first');
    expect(banner()).toBeNull();
  });

  it('a failed first load shows the error with Try again, which loads again', async () => {
    renderRoot();
    await settle(0, new Error('offline'));
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
    expect(screen.queryByText('Loading your groups…')).toBeNull();
    expect(shown()).toBeNull();
    expect(banner()).toBeNull();

    await click('Try again');
    expect(fake.pending).toHaveLength(2);
    await settle(1, 'second try');
    expect(shown()).toBe('alice: second try');
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it('a failed refresh after posting keeps the app, with a banner and Try again', async () => {
    renderRoot();
    await settle(0, 'first');
    await click('Post');
    await settle(1, new Error('offline'));
    expect(shown()).toBe('alice: first');
    expect(screen.getByRole('alert')).toHaveTextContent(BANNER);

    await click('Try again');
    await settle(2, 'with my post');
    expect(shown()).toBe('alice: with my post');
    expect(banner()).toBeNull();
  });

  it('coming back on screen shows newer scores, and a failed quiet load shows no banner', async () => {
    renderRoot();
    await settle(0, 'first');
    comeBack();
    await settle(1, 'friend posted');
    expect(shown()).toBe('alice: friend posted');
    comeBack();
    await settle(2, new Error('offline'));
    expect(shown()).toBe('alice: friend posted');
    expect(banner()).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('coming back on screen clears the banner once it loads', async () => {
    renderRoot();
    await settle(0, 'first');
    await click('Post');
    await settle(1, new Error('offline'));
    expect(banner()).not.toBeNull();
    comeBack();
    await settle(2, 'fresh');
    expect(banner()).toBeNull();
    expect(shown()).toBe('alice: fresh');
  });

  it('a quiet load that fails before anything loaded shows the error, not "Loading…" for good', async () => {
    renderRoot();
    comeBack();
    await settle(1, new Error('offline'));
    expect(screen.getByRole('status')).toHaveTextContent(FAILED);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // The slow first load still wins if it answers.
    await settle(0, 'first');
    expect(shown()).toBe('alice: first');
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});

describe('switching accounts', () => {
  it('the new account starts at "Loading…", never with the old account’s data', async () => {
    const { rerender } = renderRoot();
    await settle(0, 'first');
    expect(shown()).toBe('alice: first');

    fake.userId = 'bob';
    rerender(<Root initialShare={null} initialJoin={null} />);
    expect(shown()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your groups…');
    expect(fake.pending.at(-1)?.userId).toBe('bob');
    await settle(fake.pending.length - 1, 'first');
    expect(shown()).toBe('bob: first');
  });

  it('a late answer for the old account is ignored, success or failure', async () => {
    const { rerender } = renderRoot();
    await settle(0, 'first');
    comeBack(); // load 1, alice, slow
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Post' })); // load 2, alice, slow
    });

    fake.userId = 'bob';
    rerender(<Root initialShare={null} initialJoin={null} />);
    const bobLoad = fake.pending.findIndex((p) => p.userId === 'bob');
    expect(bobLoad).toBeGreaterThan(2);

    await settle(1, 'late');
    await settle(2, new Error('offline'));
    expect(shown()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your groups…');

    await settle(bobLoad, 'first');
    expect(shown()).toBe('bob: first');
    expect(banner()).toBeNull();
  });

  it('the old account’s first load answering after the switch is ignored', async () => {
    const { rerender } = renderRoot();
    fake.userId = 'bob';
    rerender(<Root initialShare={null} initialJoin={null} />);
    const bobLoad = fake.pending.findIndex((p) => p.userId === 'bob');
    await settle(0, 'alice data');
    expect(shown()).toBeNull();
    await settle(bobLoad, 'first');
    expect(shown()).toBe('bob: first');
  });

  it('coming back on screen after the switch loads only the new account', async () => {
    const { rerender } = renderRoot();
    await settle(0, 'first');
    fake.userId = 'bob';
    rerender(<Root initialShare={null} initialJoin={null} />);
    const before = fake.pending.length;
    comeBack();
    expect(fake.pending.slice(before).map((p) => p.userId)).toEqual(['bob']);
  });
});
