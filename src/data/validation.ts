// Rules both stores and the screens share. The limits must match the check
// constraints in supabase/migrations/20261218000000_initial_schema.sql
// (profiles.display_name and groups.name).

/** Days of posts the app loads; the day bar doesn't page back further. */
export const HISTORY_DAYS = 14;

export const MAX_DISPLAY_NAME = 20;
export const MAX_GROUP_NAME = 30;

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
