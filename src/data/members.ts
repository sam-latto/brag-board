// Who can remove people from a group, shared by both stores. The server has the
// same rules (supabase/migrations/20261218000400_remove_members.sql); these
// checks only give a friendly message before asking it. The messages are the
// server's own, word for word (supabaseStore's friendlyError passes them on).
import type { AppState, Group } from './types';

export const ONLY_STARTER = 'Only the person who started this group can do that.';
export const CANT_REMOVE_STARTER = 'You can’t remove the person who started the group.';
export const NOT_IN_GROUP = 'They’re not in this group.';
export const REMOVED_FROM_GROUP =
  'You were removed from this group, so this invite doesn’t work for you. Ask the person who started it to let you back in.';

/** Whether this person started the group and is still in it, so can remove people. */
export const canRemovePeople = (group: Group, memberId: string): boolean =>
  group.createdBy === memberId && group.memberIds.includes(memberId);

type Checked = { ok: true; group: Group } | { ok: false; error: string };

/** The group, if `me` started it and is still in it. */
export function checkStarter(state: AppState, me: string, groupId: string): Checked {
  const group = state.groups.find((g) => g.id === groupId);
  return group && canRemovePeople(group, me) ? { ok: true, group } : { ok: false, error: ONLY_STARTER };
}

export function checkRemoveMember(state: AppState, me: string, groupId: string, memberId: string): Checked {
  const check = checkStarter(state, me, groupId);
  if (!check.ok) return check;
  if (memberId === me) return { ok: false, error: CANT_REMOVE_STARTER };
  if (!check.group.memberIds.includes(memberId)) return { ok: false, error: NOT_IN_GROUP };
  return check;
}

/** The last day this person posted anything we have loaded (YYYY-MM-DD), if any. */
export function lastPostedDay(state: AppState, memberId: string): string | undefined {
  let last: string | undefined;
  for (const post of state.posts) {
    if (post.memberId === memberId && (!last || post.day > last)) last = post.day;
  }
  return last;
}
