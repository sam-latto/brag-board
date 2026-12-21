import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useRefreshingState } from './refreshingState';

const FAILED = 'Couldn’t load.';

/** A load the test answers by hand, in any order. */
function manualLoads() {
  const pending: { resolve: (v: string) => void; reject: (e: Error) => void }[] = [];
  const loadAll = () =>
    new Promise<string>((resolve, reject) => {
      pending.push({ resolve, reject });
    });
  const settle = async (i: number, result: string | Error) => {
    await act(async () => {
      const load = pending[i];
      if (!load) throw new Error(`load ${i} hasn’t started`);
      if (result instanceof Error) load.reject(result);
      else load.resolve(result);
    });
  };
  return { loadAll, pending, settle };
}

function comeBack() {
  act(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

afterEach(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

function setup() {
  const loads = manualLoads();
  const hook = renderHook(() => useRefreshingState(loads.loadAll, FAILED));
  return { ...loads, ...hook };
}

describe('useRefreshingState', () => {
  it('loads on mount, then shows it', async () => {
    const { result, settle } = setup();
    expect(result.current.state).toBeNull();
    await settle(0, 'first');
    expect(result.current.state).toBe('first');
    expect(result.current.loadError).toBeNull();
  });

  it('loads again quietly when the app comes back on screen', async () => {
    const { result, settle, pending } = setup();
    await settle(0, 'first');
    comeBack();
    expect(pending).toHaveLength(2);
    await settle(1, 'fresh');
    expect(result.current.state).toBe('fresh');
  });

  it('a failed quiet load keeps what’s shown, with no error', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    comeBack();
    await settle(1, new Error('offline'));
    expect(result.current.state).toBe('first');
    expect(result.current.loadError).toBeNull();
  });

  it('a quiet load while another is running doesn’t start a second', async () => {
    const { settle, pending } = setup();
    await settle(0, 'first');
    comeBack();
    comeBack();
    expect(pending).toHaveLength(2);
    await settle(1, 'fresh');
    comeBack();
    expect(pending).toHaveLength(3);
  });

  it('an older load that answers late doesn’t undo a newer one', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    comeBack(); // load 1, slow
    let reloaded: boolean | undefined;
    act(() => {
      void result.current.reload().then((ok) => (reloaded = ok)); // load 2, after posting
    });
    await settle(2, 'with my post');
    await settle(1, 'before my post');
    expect(result.current.state).toBe('with my post');
    expect(reloaded).toBe(true);
  });

  it('an older load that succeeds is kept when a newer one fails', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    let reloaded: boolean | undefined;
    act(() => {
      void result.current.reload().then((ok) => (reloaded = ok)); // load 1, after posting
    });
    comeBack(); // load 2
    await settle(1, 'with my post');
    await settle(2, new Error('offline'));
    expect(result.current.state).toBe('with my post');
    expect(result.current.loadError).toBeNull();
    expect(reloaded).toBe(true);
  });

  it('an older reload that fails late doesn’t show an error over newer data', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    let reloaded: boolean | undefined;
    act(() => {
      void result.current.reload().then((ok) => (reloaded = ok)); // load 1
    });
    comeBack(); // load 2
    await settle(2, 'fresh');
    await settle(1, new Error('offline'));
    expect(result.current.state).toBe('fresh');
    expect(result.current.loadError).toBeNull();
    expect(reloaded).toBe(true);
  });

  it('a failed reload says so, and returns false', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    let reloaded: boolean | undefined;
    act(() => {
      void result.current.reload().then((ok) => (reloaded = ok));
    });
    await settle(1, new Error('offline'));
    expect(reloaded).toBe(false);
    expect(result.current.state).toBe('first');
    expect(result.current.loadError).toBe(FAILED);
  });

  it('a successful quiet load clears an earlier refresh error', async () => {
    const { result, settle } = setup();
    await settle(0, 'first');
    act(() => {
      void result.current.reload();
    });
    await settle(1, new Error('offline'));
    expect(result.current.loadError).toBe(FAILED);
    comeBack();
    await settle(2, 'fresh');
    expect(result.current.loadError).toBeNull();
    expect(result.current.state).toBe('fresh');
  });

  it('shows the error, not "Loading…" for good, when the first load is overtaken and the quiet one fails', async () => {
    const { result, settle } = setup();
    comeBack(); // before the first load answers
    await settle(1, new Error('offline'));
    expect(result.current.state).toBeNull();
    expect(result.current.loadError).toBe(FAILED);
    await settle(0, new Error('offline'));
    expect(result.current.loadError).toBe(FAILED);
  });

  it('a first load that fails after a newer one succeeded shows no error', async () => {
    const { result, settle } = setup();
    comeBack();
    await settle(1, 'fresh');
    await settle(0, new Error('offline'));
    expect(result.current.state).toBe('fresh');
    expect(result.current.loadError).toBeNull();
  });

  it('ignores answers after unmounting', async () => {
    const { result, settle, unmount } = setup();
    unmount();
    await settle(0, 'late');
    expect(result.current.state).toBeNull();
    expect(result.current.loadError).toBeNull();
  });
  it('a successful reload returns true and clears an earlier error', async () => {
    const { result, settle } = setup();
    await settle(0, new Error('offline'));
    expect(result.current.loadError).toBe(FAILED);
    let reloaded: boolean | undefined;
    act(() => {
      void result.current.reload().then((ok) => (reloaded = ok));
    });
    await settle(1, 'first');
    expect(reloaded).toBe(true);
    expect(result.current.state).toBe('first');
    expect(result.current.loadError).toBeNull();
  });

  it('going off screen doesn’t load', async () => {
    const { settle, pending } = setup();
    await settle(0, 'first');
    act(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(pending).toHaveLength(1);
  });

  it('visibilitychange and pageshow together start one quiet load, not two', async () => {
    const { result, settle, pending } = setup();
    await settle(0, 'first');
    act(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      const shown = new Event('pageshow') as PageTransitionEvent;
      Object.defineProperty(shown, 'persisted', { value: true });
      window.dispatchEvent(shown);
    });
    expect(pending).toHaveLength(2);
    await settle(1, 'fresh');
    expect(result.current.state).toBe('fresh');
  });

  it('a quiet load can start again after one fails', async () => {
    const { settle, pending } = setup();
    await settle(0, 'first');
    comeBack();
    await settle(1, new Error('offline'));
    comeBack();
    expect(pending).toHaveLength(3);
  });

  it('a reload while a quiet load runs still starts its own load', async () => {
    const { result, settle, pending } = setup();
    await settle(0, 'first');
    comeBack();
    act(() => {
      void result.current.reload();
    });
    expect(pending).toHaveLength(3);
    await settle(2, 'with my post');
    expect(result.current.state).toBe('with my post');
  });

  it('ignores a late failure after unmounting', async () => {
    const { result, settle, unmount } = setup();
    await settle(0, 'first');
    comeBack();
    unmount();
    await settle(1, new Error('offline'));
    expect(result.current.state).toBe('first');
    expect(result.current.loadError).toBeNull();
  });

  it('stops loading when shown again once unmounted', async () => {
    const { settle, pending, unmount } = setup();
    await settle(0, 'first');
    unmount();
    comeBack();
    expect(pending).toHaveLength(1);
  });

  it('never applies a load started with an older loadAll, even without a remount', async () => {
    const a = manualLoads();
    const b = manualLoads();
    const { result, rerender } = renderHook(({ loadAll }) => useRefreshingState(loadAll, FAILED), {
      initialProps: { loadAll: a.loadAll },
    });
    rerender({ loadAll: b.loadAll });
    await a.settle(0, 'account A');
    expect(result.current.state).toBeNull();
    await b.settle(0, 'account B');
    expect(result.current.state).toBe('account B');
  });

  it('ignores a failure from an older loadAll', async () => {
    const a = manualLoads();
    const b = manualLoads();
    const { result, rerender } = renderHook(({ loadAll }) => useRefreshingState(loadAll, FAILED), {
      initialProps: { loadAll: a.loadAll },
    });
    rerender({ loadAll: b.loadAll });
    await b.settle(0, 'account B');
    await a.settle(0, new Error('offline'));
    expect(result.current.state).toBe('account B');
    expect(result.current.loadError).toBeNull();
  });
});
