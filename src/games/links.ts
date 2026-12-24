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

// ---- Links people add for games they added (docs/design/game-link-custom.md) ----
// Strangers see and tap these, so they're held to more than safeGameUrl asks.

/**
 * What a saved link looks like: https, a named site (not an IP address), and no login,
 * port, spaces, quotes or angle brackets. Must match the check on games.url in
 * supabase/migrations/20261224000200_game_links.sql.
 */
const ALLOWED_LINK =
  /^https:\/\/([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])\/[A-Za-z0-9._~:/?#@!$&()*+,;=%[\]-]*$/;

const EXAMPLE_LINK = 'https://chainle.io';
const TOO_LONG = 'That link is too long. Try the game’s main page.';
const NOT_A_LINK = `That link won’t work here. It should look like ${EXAMPLE_LINK}.`;

export type CheckedLink = { ok: true; url: string; site: string } | { ok: false; error: string };

/** The site a link opens, to show wherever it can be tapped: "chainle.io". */
function siteOf(url: string): string {
  const host = new URL(url).hostname;
  const bare = host.replace(/^www\./, '');
  return bare.includes('.') ? bare : host;
}

/** A saved link and its site, or null if it isn't one the app may open. */
export function addedGameLink(url: string | null | undefined): { url: string; site: string } | null {
  if (!url || url.length > MAX_URL_LENGTH || !ALLOWED_LINK.test(url) || safeGameUrl(url) !== url) return null;
  return { url, site: siteOf(url) };
}

/** Checks and tidies an address someone typed or pasted. "chainle.io" gets its https://. */
export function checkGameLink(raw: string): CheckedLink {
  const typed = raw.trim();
  if (typed.length > MAX_URL_LENGTH) return { ok: false, error: TOO_LONG };
  const isHttp = /^http:\/\//i.test(typed);
  const address = isHttp
    ? typed.replace(/^http/i, 'https')
    : /^[a-z][a-z0-9+.-]*:\/\//i.test(typed)
      ? typed
      : `https://${typed}`;
  // A few characters are fine in an address but not in ALLOWED_LINK: write them the encoded way.
  const tidied = safeGameUrl(address)?.replace(/['^`{|}]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  if (tidied && tidied.length > MAX_URL_LENGTH) return { ok: false, error: TOO_LONG };
  const link = addedGameLink(tidied);
  if (!link) return { ok: false, error: NOT_A_LINK };
  if (isHttp)
    return { ok: false, error: `Links have to start with https://. Try https://${new URL(link.url).hostname}.` };
  return { ok: true, ...link };
}

/** A link as people write it: without the slash after a bare site. */
export const shownLink = (url: string) => url.replace(/^(https:\/\/[^/]+)\/$/, '$1');

/** What a sentence can put right after an address. */
const END_PUNCTUATION = /[.,;:!?)\]'*]{1,20}$/;

export interface FoundLink {
  /** Just the site, e.g. "https://chainle.io". */
  link: string;
  /** Whether the result's address had more after the site. */
  wasCut: boolean;
}

/**
 * The first usable web address in a shared result, cut to its site: the rest can lead to
 * one person's result or carry their referral code, and everyone would open it.
 */
export function linkInResult(text: string): FoundLink | null {
  for (const [, host = '', rest = ''] of text.matchAll(/https:\/\/([^\s<>"/?#]+)([^\s<>"]*)/gi)) {
    // An emoji or curly quote right after the address isn't part of it. A letter is
    // ("my.spaß.de"), and cutting there would name another site, so that one is skipped.
    const plain = /^[!-~]*/.exec(host)![0];
    const next = host.slice(plain.length);
    // So is anything with another dot further on, whichever dot it is.
    if (/^[\p{L}\p{N}\p{M}]|[.。．｡]/u.test(next.replace(END_PUNCTUATION, ''))) continue;
    const checked = checkGameLink(`https://${plain.replace(END_PUNCTUATION, '')}`);
    if (!checked.ok) continue;
    const more = next ? '' : rest.replace(END_PUNCTUATION, '');
    return { link: shownLink(checked.url), wasCut: more !== '' && more !== '/' };
  }
  return null;
}

/**
 * A site's name cut to about `max` characters. It loses whole parts from its start: the end
 * says whose site it is, so "chainle.io.evil.example" can't pass for "chainle.io", and
 * "notchainle.io" is never cut to "…chainle.io". The last two parts always stay whole.
 */
export function shortSite(site: string, max: number): string {
  let rest = site;
  while (rest.length > max && rest.split('.').length > 2) rest = rest.slice(rest.indexOf('.') + 1);
  return rest === site ? site : `…${rest}`;
}
