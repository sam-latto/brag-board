// Reloading while a few screens deep: the browser still has the entries, but the app opens on its board.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./data/supabaseClient', () => ({ supabase: null }));

const depth = () => (window.history.state as { backDepth?: number } | null)?.backDepth ?? 0;
const phoneBack = () => act(async () => window.history.back());
const board = () => screen.findByRole('table', { name: /scores for/ });
/** On the entry from before any of the app's, so the next Back leaves the app. */
const atBase = () => (window.history.state as { test?: string } | null)?.test === 'base';
let listeners: EventListenerOrEventListenerObject[] = [];

/** Starts the app afresh, as a reload does, with `count` of its entries already in the browser. */
async function reloadAt(count: number) {
  window.history.pushState({ test: 'base' }, '');
  for (let backDepth = 1; backDepth <= count; backDepth++) window.history.pushState({ backDepth }, '');
  vi.resetModules();
  const { startPhoneBack } = await import('./lib/phoneBack');
  startPhoneBack();
  const { Root } = await import('./Root');
  const { AuthProvider } = await import('./data/auth');
  render(
    <AuthProvider>
      <Root initialShare={null} initialJoin={null} />
    </AuthProvider>,
  );
  await board();
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (name: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      if (name === 'popstate') listeners.push(listener);
      add(name, listener, options);
    },
  );
});
afterEach(async () => {
  cleanup();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
  // Each fresh copy of the app listens to the same window.
  for (const listener of listeners) window.removeEventListener('popstate', listener);
  listeners = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('has no leftover Backs that do nothing on the board after a reload', async () => {
  await reloadAt(3);
  await waitFor(() => expect(atBase()).toBe(true));
});

it('goes back from a screen opened after a reload', async () => {
  await reloadAt(3);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
  });
  await waitFor(() => expect(depth()).toBe(1));
  await phoneBack();
  await board();
  await waitFor(() => expect(atBase()).toBe(true));
});
