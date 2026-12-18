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
  const fromLink = /[?&]join=([^\s&#]+)/.exec(raw)?.[1];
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

/** Reads the invite code from an address's query string (?join=…), if there is one. */
export function readJoinCode(search: string): string | null {
  const code = new URLSearchParams(search).get('join')?.trim();
  return code ? code.slice(0, 40) : null;
}

/** Removes ?join=… from the address so a reload doesn't open the join screen again. */
export function clearJoinCode(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete('join');
  window.history.replaceState(null, '', url);
}

/** A random code in the same format, for sample data only. Real codes come from the server. */
export function sampleInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return formatCode([...bytes].map((b) => ALPHABET[b % 32]).join(''));
}
