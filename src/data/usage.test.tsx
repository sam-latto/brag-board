// Counting for the owner's dashboard: every open, every failure once, nothing
// pasted, and never in the app's way.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('./supabaseClient', () => ({ supabase: { rpc } }));

const OK = { data: null, error: null };
const OFFLINE = { data: null, error: { message: 'Failed to fetch' } };
const MINUTE = 60_000;

let usage: typeof import('./usage');
const callsTo = (name: string) => rpc.mock.calls.filter(([fn]) => fn === name);
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));

function setVisible(visible: boolean) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
  document.dispatchEvent(new Event('visibilitychange'));
}

/** A fresh copy of the module, as after closing and opening the app. */
async function reopenApp() {
  vi.resetModules();
  usage = await import('./usage');
}

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date('2026-12-28T15:00:00Z') });
  localStorage.clear();
  rpc.mockReset().mockResolvedValue(OK);
  await reopenApp();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('counts an open, and another only after 5 minutes away', async () => {
  renderHook(() => usage.useRecordOpens());
  await settle();
  expect(callsTo('record_open')).toHaveLength(1);

  await act(() => vi.advanceTimersByTimeAsync(60 * MINUTE)); // a long look is still one open
  setVisible(false);
  await act(() => vi.advanceTimersByTimeAsync(4 * MINUTE));
  setVisible(true);
  await settle();
  expect(callsTo('record_open')).toHaveLength(1);

  setVisible(false);
  await act(() => vi.advanceTimersByTimeAsync(5 * MINUTE));
  setVisible(true);
  await settle();
  expect(callsTo('record_open')).toHaveLength(2);
});

it('sends what failed and where, with nothing about who or what was pasted', async () => {
  usage.recordEvent('post-failed', { route: 'share', game: 'wordle' });
  await settle();
  expect(callsTo('record_event')).toEqual([
    [
      'record_event',
      {
        event: 'post-failed',
        route: 'share',
        platform: 'other',
        game: 'wordle',
        happened_at: '2026-12-28T15:00:00.000Z',
      },
    ],
  ]);
});

it('keeps failures from offline and sends each once later, even after the app was closed', async () => {
  rpc.mockResolvedValue(OFFLINE);
  usage.recordEvent('load-failed');
  usage.recordEvent('post-failed', { route: 'paste' });
  await settle();

  await reopenApp();
  rpc.mockReset().mockResolvedValue(OK);
  renderHook(() => usage.useRecordOpens());
  await settle();
  expect(callsTo('record_event').map(([, sent]) => sent.event)).toEqual(['load-failed', 'post-failed']);

  usage.recordEvent('crashed');
  await settle();
  expect(callsTo('record_event')).toHaveLength(3);
});

it('keeps only the latest 50 while offline', async () => {
  rpc.mockResolvedValue(OFFLINE);
  for (let i = 0; i < 60; i++) usage.recordEvent('load-failed');
  await settle();
  expect(JSON.parse(localStorage.getItem('brag-board.usage-queue')!)).toHaveLength(50);
});

it('never throws, even with no connection, no storage or a damaged queue', async () => {
  localStorage.setItem('brag-board.usage-queue', '{not json');
  await reopenApp();
  rpc.mockRejectedValue(new Error('offline'));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('refused');
  });
  renderHook(() => usage.useRecordOpens());
  expect(() => usage.recordEvent('crashed')).not.toThrow();
  await settle();
});

it('counts one crash per page load', async () => {
  usage.countCrashes();
  window.dispatchEvent(new Event('unhandledrejection'));
  window.dispatchEvent(new Event('unhandledrejection'));
  await settle();
  expect(callsTo('record_event')).toHaveLength(1);
});

it('isn’t held up by a damaged event, or one the server will never take', async () => {
  localStorage.setItem('brag-board.usage-queue', '[null]');
  await reopenApp();
  rpc.mockImplementation((_name, sent) =>
    Promise.resolve(
      sent?.event === 'load-failed'
        ? { data: null, error: { code: '22007', message: 'invalid input syntax for type timestamp with time zone' } }
        : OK,
    ),
  );
  usage.recordEvent('load-failed');
  usage.recordEvent('crashed');
  await settle();
  usage.recordEvent('screenshot-failed');
  await settle();
  const sent = callsTo('record_event').map(([, event]) => event?.event);
  expect(sent).toEqual(expect.arrayContaining(['crashed', 'screenshot-failed']));
});
