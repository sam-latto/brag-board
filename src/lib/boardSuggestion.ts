// The board's "A game you might like" card (docs/design/profile-v2.md, frame 7):
// at most once a week, only after you've posted today, never the same game twice,
// and off for good with the profile's switch. Kept on this phone, like the account.
import { addDays } from './dates';

const OFF = (memberId: string) => `bragboard.ideas.off.${memberId}`;
const LAST = (memberId: string) => `bragboard.ideas.last.${memberId}`;

interface LastShown {
  /** The day the card was last shown, or found nothing to show (YYYY-MM-DD). */
  day: string;
  /** The game it showed that day, or null if there was none. */
  gameId: string | null;
  /** Closed with the X that day. */
  closed: boolean;
  /** Every game the card has shown, so none comes back. */
  shown: string[];
}

export const CARD_EVERY_DAYS = 7;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or full storage: the card just shows by the defaults.
  }
}

/** The stored card record, or null if there's none or it isn't the shape this code writes. */
function readLast(memberId: string): LastShown | null {
  const v = read<Partial<LastShown>>(LAST(memberId));
  const ok =
    v !== null &&
    typeof v === 'object' &&
    typeof v.day === 'string' &&
    (typeof v.gameId === 'string' || v.gameId === null) &&
    typeof v.closed === 'boolean' &&
    Array.isArray(v.shown);
  return ok ? (v as LastShown) : null;
}

/** The profile's "Show game ideas on the board" switch. On unless turned off. */
export function boardSuggestionsOn(memberId: string): boolean {
  return read<boolean>(OFF(memberId)) !== true;
}

export function setBoardSuggestionsOn(memberId: string, on: boolean) {
  write(OFF(memberId), !on);
}

function isDue(last: LastShown | null, today: string): boolean {
  if (!last) return true;
  if (last.day === today) return !last.closed && last.gameId !== null;
  return today >= addDays(last.day, CARD_EVERY_DAYS);
}

/** Whether a card could show today at all, before any suggestions are loaded. */
export function boardSuggestionDue(memberId: string, today: string): boolean {
  return boardSuggestionsOn(memberId) && isDue(readLast(memberId), today);
}

/**
 * Picks the game the card shows today, and records it: today's game (while it's
 * still suggested), or else the first one the card hasn't shown before. With none, it
 * records that, so the card doesn't look again for a week.
 */
export function takeBoardSuggestion(memberId: string, today: string, gameIds: string[]): string | null {
  if (!boardSuggestionsOn(memberId)) return null;
  const last = readLast(memberId);
  if (!isDue(last, today)) return null;
  // One game a day: if today's game is no longer suggested (you posted or hid it), none until next time.
  if (last?.day === today && last.gameId !== null) return gameIds.includes(last.gameId) ? last.gameId : null;
  const shown = last?.shown ?? [];
  const next = gameIds.find((id) => !shown.includes(id)) ?? null;
  write(LAST(memberId), {
    day: today,
    gameId: next,
    closed: next === null,
    shown: next === null ? shown : [...shown, next],
  } satisfies LastShown);
  return next;
}

/** The X: hides the card until next week. */
export function closeBoardSuggestion(memberId: string) {
  const last = readLast(memberId);
  if (last) write(LAST(memberId), { ...last, closed: true });
}
