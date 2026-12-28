// Offering the "Add to Brag Board" Shortcut, to post from the iPhone Share menu
// (docs/design/shortcut-card.md): whether it's connected, and who said "Not now".
import type { PostingKeyInfo } from '../data/types';
import { localDay, relativeDayName, shortDate } from './dates';
import { isIos } from './installContext';
import { SHORTCUT_URL } from './postingKey';

/** Whether this device can use the Shortcut at all: an iPhone or iPad, once its link is set. */
export const canUseShareMenu = () => SHORTCUT_URL !== null && isIos();

/**
 * How far someone has got. It goes by the server's record of the key, not a key saved on
 * this phone: copying a key isn't the same as having a Shortcut that works.
 */
export type ShareMenuStatus = 'not-started' | 'unfinished' | 'connected' | 'unknown';

export function shareMenuStatus(key: PostingKeyInfo | null | undefined): ShareMenuStatus {
  if (key === undefined) return 'unknown';
  if (key === null) return 'not-started';
  return key.lastUsedAt === null ? 'unfinished' : 'connected';
}

/** When the Shortcut was last used: "today", "yesterday", or "Thu, Dec 17". */
export function usedWhen(iso: string): string {
  const day = localDay(new Date(iso));
  const name = relativeDayName(day);
  return name === 'Today' || name === 'Yesterday' ? name.toLowerCase() : shortDate(day);
}

const cardClosedKey = (memberId: string) => `brag-board.share-menu-card-closed.${memberId}`;
const hintHiddenUntilKey = (memberId: string) => `brag-board.share-menu-hint-hidden-until.${memberId}`;
const HINT_PAUSE_DAYS = 14;

/**
 * What the board's card is about: starting, or finishing with this key. "Not now" closes that
 * one for good, so starting later, or resetting the key, can bring up "Finish" once more.
 */
export const cardSubject = (key: PostingKeyInfo | null | undefined) => key?.last4 ?? 'start';

/** The subject of the card closed with "Not now" on this phone, if any. */
export function closedCard(memberId: string): string | null {
  try {
    return localStorage.getItem(cardClosedKey(memberId));
  } catch {
    return null;
  }
}

/** Whether the post sheet's hint is still paused by a "Not now". */
export function isHintPaused(memberId: string): boolean {
  try {
    return Number(localStorage.getItem(hintHiddenUntilKey(memberId)) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

/** "Not now", on the card or the hint: closes the card for good, and pauses the hint for two weeks. */
export function saveNotNow(memberId: string, subject: string): void {
  try {
    localStorage.setItem(cardClosedKey(memberId), subject);
    localStorage.setItem(hintHiddenUntilKey(memberId), String(Date.now() + HINT_PAUSE_DAYS * 86_400_000));
  } catch {
    // Storage refused: they stay hidden until the app is next opened.
  }
}
