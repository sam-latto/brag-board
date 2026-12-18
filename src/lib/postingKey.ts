// The posting key the iPhone Shortcut uses to post as you (docs/design/iphone-shortcut.md).
// It's made on the phone; the server keeps only a hash. This phone keeps the key
// itself, so "Copy key" works again later without a reset.

// 32 characters from 32 letters and digits: 160 random bits, no bias.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A new key, like bb_7KQ2M9XD… The bb_ prefix lets secret scanners spot one. */
export function makePostingKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `bb_${[...bytes].map((b) => ALPHABET[b % 32]).join('')}`;
}

const storageKey = (userId: string) => `brag-board.posting-key.${userId}`;

export function savedPostingKey(userId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
}

export function savePostingKey(userId: string, key: string): void {
  try {
    localStorage.setItem(storageKey(userId), key);
  } catch {
    // Storage refused: Copy key will offer a reset next time.
  }
}

/** The Shortcut's iCloud link, set in VITE_SHORTCUT_URL. Without it the feature is hidden. */
export const SHORTCUT_URL: string | null = /^https:\/\/www\.icloud\.com\/shortcuts\/[A-Za-z0-9]+$/.test(
  import.meta.env.VITE_SHORTCUT_URL ?? '',
)
  ? (import.meta.env.VITE_SHORTCUT_URL as string)
  : null;
