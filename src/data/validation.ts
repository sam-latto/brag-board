// Rules both stores and the screens share. The limits must match the check
// constraints in supabase/migrations/20261218000000_initial_schema.sql
// (profiles.display_name and groups.name).

/** Days of posts the app loads; the day bar doesn't page back further. */
export const HISTORY_DAYS = 14;

export const MAX_DISPLAY_NAME = 20;
export const MAX_GROUP_NAME = 30;
/** Must match games.name in the schema. */
export const MAX_GAME_NAME = 40;
/** Must match the group_games_limit trigger in 20261218000100_spam_limits.sql. */
export const MAX_GROUP_GAMES = 50;

export const WRONG_INVITE_CODE = 'That code doesn’t match a group. Check it and try again.';

type Check = { ok: true; value: string } | { ok: false; error: string };

function checkLength(raw: string, max: number): Check {
  const value = raw.trim();
  return value.length >= 1 && value.length <= max
    ? { ok: true, value }
    : { ok: false, error: `Use 1 to ${max} characters.` };
}

export const checkDisplayName = (name: string) => checkLength(name, MAX_DISPLAY_NAME);
export const checkGroupName = (name: string) => checkLength(name, MAX_GROUP_NAME);
// Control and invisible characters, which would let one name look like another.
// The same list as add_custom_game() in 20261218000300_add_games.sql.
const HIDDEN_RANGES: [number, number][] = [
  [0x00, 0x1f],
  [0x7f, 0x9f],
  [0xad, 0xad],
  [0x34f, 0x34f],
  [0x61c, 0x61c],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x206f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
];
const isHidden = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return HIDDEN_RANGES.some(([from, to]) => code >= from && code <= to);
};

export function checkGameName(name: string): Check {
  if ([...name].some(isHidden)) return { ok: false, error: 'Use letters, numbers and spaces in the name.' };
  return checkLength(name, MAX_GAME_NAME);
}

/**
 * How game names are compared: ignoring capitals, extra spaces and look-alike
 * forms. Must match private.game_name_key() in the schema, which keeps names unique.
 */
export const gameNameKey = (name: string) => name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
export const sameGameName = (a: string, b: string) => gameNameKey(a) === gameNameKey(b);
