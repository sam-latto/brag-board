import type { GameDefinition } from './types';

const MAX_URL_LENGTH = 300;

/**
 * Returns a link that is safe to open from the app, or null. Only plain
 * `https://` addresses pass: never `javascript:`, `data:`, `http:` or any other
 * scheme, and never one with a username or password in it.
 */
export function safeGameUrl(url: string | undefined | null): string | null {
  if (!url || url.length > MAX_URL_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return null;
  return parsed.href;
}

/** The game's own web address, if it has a safe one. */
export function gameLink(game: Pick<GameDefinition, 'url'>): string | null {
  return safeGameUrl(game.url);
}
