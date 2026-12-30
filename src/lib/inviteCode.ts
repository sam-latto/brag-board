// Invite codes look like 7KQ2-M9XD-4HPT: 12 characters from an alphabet
// without I, L, O or U, made on the server (see the initial migration).
// These helpers only tidy up what people type or paste.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const formatCode = (chars: string) => `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;

/**
 * Accepts a code typed in lower case, with spaces, with look-alike letters, or a
 * whole invite link, and returns it as XXXX-XXXX-XXXX. Returns null if it can't be a code.
 * Same steps as private.normalize_invite_code() in the database, so both give the same
 * code; this one is stricter (it also checks the length and alphabet, and reads links).
 */
export function normalizeInviteCode(raw: string): string | null {
  // A whole invite message ("Join Lunch Crew on Brag Board https://…/?join=…"): use the link's code.
  // The last one, because the link follows the group's name, which could itself contain "?join=…".
  const fromLink = [...raw.matchAll(/[?&]join=([^\s&#]+)/g)].at(-1)?.[1];
  const source = fromLink ? safeDecode(fromLink) : raw;
  const chars = source
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0')
    .replace(/U/g, 'V');
  if (chars.length !== 12 || [...chars].some((c) => !ALPHABET.includes(c))) return null;
  return formatCode(chars);
}

/**
 * An invite found in pasted text: an invite link (or a message with one), or a
 * code on its own, like 7KQ2-M9XD-4HPT. Stricter than normalizeInviteCode, so other
 * copied text that happens to have 12 letters and digits isn't taken for a code.
 */
export function inviteFromPaste(text: string): string | null {
  const trimmed = text.trim();
  const looksLikeCode = /^[A-Za-z0-9]{4}[\s-]?[A-Za-z0-9]{4}[\s-]?[A-Za-z0-9]{4}$/.test(trimmed);
  return looksLikeCode || /[?&]join=/.test(trimmed) ? normalizeInviteCode(trimmed) : null;
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The link friends tap to join a group. */
export function inviteLink(code: string, origin: string = window.location.origin): string {
  return `${origin}/?join=${encodeURIComponent(code)}`;
}

/** The welcome message sent along with the invite link, for friends who haven't heard of the app. */
export function inviteMessage(groupName: string): string {
  return [
    `Join ${groupName} on Brag Board!`,
    'Brag Board is a leaderboard for friends who play daily phone games, like Wordle, Krillion and PaintSwirl. Play as usual, post the result each game lets you share, and see how everyone in the group did that day.',
    'Groups are private, so you need this invite to get in. There’s no email or password: just open the link and pick a name.',
  ].join('\n\n');
}

/** Reads the invite code from an address's query string (?join=…), if there is one. */
export function readJoinCode(search: string): string | null {
  const code = new URLSearchParams(search).get('join')?.trim();
  return code ? code.slice(0, 40) : null;
}

const KEPT_KEY = 'brag-board.join-code';

/**
 * Keeps an invite code for this tab, so it survives a reload while someone is
 * still on the "add to home screen" step (iPhone may reload the tab meanwhile).
 */
export function keepJoinCode(code: string): void {
  try {
    sessionStorage.setItem(KEPT_KEY, code);
  } catch {
    // Storage refused: the code still works until a reload.
  }
}

export function keptJoinCode(): string | null {
  try {
    return readJoinCode(`?join=${encodeURIComponent(sessionStorage.getItem(KEPT_KEY) ?? '')}`);
  } catch {
    return null;
  }
}

/** Once signed in, the Join screen has the code: forget it. */
export function forgetJoinCode(): void {
  try {
    sessionStorage.removeItem(KEPT_KEY);
  } catch {
    // Nothing kept.
  }
}

/** Removes ?join=… from the address so a reload doesn't open the join screen again. */
export function clearJoinCode(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('join');
  window.history.replaceState(window.history.state, '', url);
}

/** A random code in the same format, for sample data only. Real codes come from the server. */
export function sampleInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return formatCode([...bytes].map((b) => ALPHABET[b % 32]).join(''));
}
