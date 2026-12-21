import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWhenShownAgain } from './whenShownAgain';

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

function pageShow(persisted: boolean) {
  const event = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
}

afterEach(() => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

describe('useWhenShownAgain', () => {
  it('doesn’t run on the first load', () => {
    const onShown = vi.fn();
    renderHook(() => useWhenShownAgain(onShown));
    expect(onShown).not.toHaveBeenCalled();
  });

  it('runs each time the app comes back on screen, not when it goes away', () => {
    const onShown = vi.fn();
    renderHook(() => useWhenShownAgain(onShown));
    setVisibility('hidden');
    expect(onShown).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(onShown).toHaveBeenCalledTimes(1);
    setVisibility('hidden');
    setVisibility('visible');
    expect(onShown).toHaveBeenCalledTimes(2);
  });

  it('runs when the page is restored from the back-forward cache, not on a fresh pageshow', () => {
    const onShown = vi.fn();
    renderHook(() => useWhenShownAgain(onShown));
    pageShow(false);
    expect(onShown).not.toHaveBeenCalled();
    pageShow(true);
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('calls the newest callback without adding listeners again', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ cb }) => useWhenShownAgain(cb), { initialProps: { cb: first } });
    rerender({ cb: second });
    expect(add.mock.calls.filter(([type]) => type === 'visibilitychange')).toHaveLength(1);
    setVisibility('visible');
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    add.mockRestore();
  });

  it('stops listening once unmounted', () => {
    const onShown = vi.fn();
    const { unmount } = renderHook(() => useWhenShownAgain(onShown));
    unmount();
    setVisibility('visible');
    pageShow(true);
    expect(onShown).not.toHaveBeenCalled();
  });
  it('removes exactly the listeners it added', () => {
    const addDoc = vi.spyOn(document, 'addEventListener');
    const removeDoc = vi.spyOn(document, 'removeEventListener');
    const addWin = vi.spyOn(window, 'addEventListener');
    const removeWin = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useWhenShownAgain(vi.fn()));
    unmount();
    const handler = (calls: unknown[][], type: string) => calls.find(([t]) => t === type)?.[1];
    expect(handler(removeDoc.mock.calls, 'visibilitychange')).toBe(handler(addDoc.mock.calls, 'visibilitychange'));
    expect(handler(removeWin.mock.calls, 'pageshow')).toBe(handler(addWin.mock.calls, 'pageshow'));
    vi.restoreAllMocks();
  });

  it('a visibilitychange while still hidden does nothing', () => {
    const onShown = vi.fn();
    renderHook(() => useWhenShownAgain(onShown));
    setVisibility('hidden');
    setVisibility('hidden');
    expect(onShown).not.toHaveBeenCalled();
  });
});
