// Counts for the owner's private dashboard (dashboard/README.md): app opens, ways
// of posting, and failures. Failures are saved without the account, and never with
// what was pasted. Nothing here may slow down or break the app, so nothing throws.
import { useEffect } from 'react';
import { isIos } from '../lib/installContext';
import { useWhenShownAgain } from '../lib/whenShownAgain';
import { supabase } from './supabaseClient';

/** How a score got into the post sheet. (Posts from the iPhone Shortcut are counted on the server.) */
export type PostRoute = 'share' | 'paste';

/** Must match the events in supabase/migrations/20261228000100_usage_stats.sql. */
type UsageEvent =
  | 'posted'
  /** A pasted or shared result no game recognizes. */
  | 'unreadable'
  | 'post-failed'
  | 'screenshot-failed'
  | 'load-failed'
  /** Creating or joining a group. */
  | 'group-failed'
  | 'sign-up-failed'
  | 'crashed';

interface QueuedEvent {
  event: UsageEvent;
  route: PostRoute | '';
  platform: 'iphone' | 'android' | 'other';
  game: string | null;
  happened_at: string;
}

const QUEUE_KEY = 'brag-board.usage-queue';
const MAX_QUEUED = 50;
const AWAY_SINCE_KEY = 'brag-board.away-since';
/** Coming back sooner than this is still the same open. */
const SAME_OPEN_MS = 5 * 60 * 1000;

function platform(): QueuedEvent['platform'] {
  if (isIos()) return 'iphone';
  return /Android/.test(navigator.userAgent) ? 'android' : 'other';
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing can refuse storage; counts are then kept only while the app is open.
  }
}

/** Storage can hold anything, and one bad event would hold up every event after it. */
function isQueuedEvent(value: unknown): value is QueuedEvent {
  if (typeof value !== 'object' || value === null) return false;
  const { event, route, platform, happened_at } = value as Record<string, unknown>;
  return (
    [event, route, platform, happened_at].every((field) => typeof field === 'string') &&
    !Number.isNaN(Date.parse(happened_at as string))
  );
}

function storedQueue(): QueuedEvent[] {
  try {
    const stored: unknown = JSON.parse(readStored(QUEUE_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter(isQueuedEvent).slice(-MAX_QUEUED) : [];
  } catch {
    return [];
  }
}

// Many failures happen because the phone is offline, so events wait here, and in
// storage in case the app is closed, until one can be sent.
let queue: QueuedEvent[] | null = null;
let sending = false;

function setQueue(events: QueuedEvent[]): void {
  queue = events.slice(-MAX_QUEUED);
  store(QUEUE_KEY, JSON.stringify(queue));
}

async function sendQueue(): Promise<void> {
  if (!supabase || sending) return;
  sending = true;
  try {
    queue ??= storedQueue();
    for (let next = queue[0]; next; next = queue[0]) {
      const { error } = await supabase.rpc('record_event', next);
      // Refused for what's in it (Postgres codes 22 and 23): drop it, or it would hold up the rest.
      const isRefused = /^2[23]/.test(error?.code ?? '');
      if (error && !isRefused) return;
      const sent = next;
      setQueue(queue.filter((e) => e !== sent));
    }
  } catch {
    // Still queued for next time.
  } finally {
    sending = false;
  }
}

/** Counts something. `game` is the game's id, if it's known. */
export function recordEvent(event: UsageEvent, details: { route?: PostRoute; game?: string } = {}): void {
  if (!supabase) return;
  queue ??= storedQueue();
  setQueue([
    ...queue,
    {
      event,
      route: details.route ?? '',
      platform: platform(),
      game: details.game ?? null,
      happened_at: new Date().toISOString(),
    },
  ]);
  void sendQueue();
}

async function recordOpen(): Promise<void> {
  if (!supabase || document.visibilityState === 'hidden') return;
  const away = Date.now() - Number(readStored(AWAY_SINCE_KEY) ?? 0);
  // Until they leave again, this open is already counted.
  store(AWAY_SINCE_KEY, String(Date.now()));
  // A time in the future means the phone's clock was changed: count it.
  if (away >= 0 && away < SAME_OPEN_MS) return;
  try {
    await supabase.rpc('record_open');
  } catch {
    // An open that can't be counted is just missed.
  }
  void sendQueue();
}

/** Counts each time a signed-in person opens the app or comes back to it. */
export function useRecordOpens(): void {
  useWhenShownAgain(() => void recordOpen());
  useEffect(() => {
    void recordOpen();
    const onHidden = () => {
      if (document.visibilityState === 'hidden') store(AWAY_SINCE_KEY, String(Date.now()));
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, []);
}

/** Counts a page load that hits an unexpected error, once however many follow. */
export function countCrashes(): void {
  let counted = false;
  const onCrash = () => {
    if (counted) return;
    counted = true;
    recordEvent('crashed');
  };
  window.addEventListener('error', onCrash);
  window.addEventListener('unhandledrejection', onCrash);
}
