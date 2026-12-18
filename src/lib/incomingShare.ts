import { MAX_SHARE_LENGTH } from '../games/parseShare';

/**
 * Reads a result sent to the app from another app's share menu (Android's share
 * target) or from the iPhone Shortcut, which both open the app with
 * ?title=…&text=…&url=… in the address.
 *
 * The text is untrusted: it only pre-fills the post sheet, and nothing is posted
 * until the signed-in person checks it and taps Post.
 */
export function readIncomingShare(search: string): string | null {
  const params = new URLSearchParams(search);
  const parts = ['title', 'text', 'url'].map((key) => params.get(key)?.trim() ?? '').filter(Boolean);
  // Some apps repeat the same text in title and text.
  const unique = [...new Set(parts)];
  const text = unique.join('\n').slice(0, MAX_SHARE_LENGTH);
  return text || null;
}

/** Removes the shared text from the address so a reload doesn't open it again. */
export function clearIncomingShare(): void {
  const url = new URL(window.location.href);
  for (const key of ['title', 'text', 'url']) url.searchParams.delete(key);
  window.history.replaceState(null, '', url);
}
