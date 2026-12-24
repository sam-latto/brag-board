// Rules for adding games to a group that already exists, shared by both stores.
// The server checks the same things (supabase/migrations/20261218000300_add_games.sql);
// these give friendlier messages first.
import { MAX_MATCH_TEXT, MAX_TOKENS, MIN_MATCH_TEXT, type NewCustomGame } from '../games/customGame';
import { allGames } from './selectors';
import type { AppState, Group } from './types';
import { checkGameName, MAX_GROUP_GAMES, sameGameName } from './validation';

type Checked<T> = ({ ok: true } & T) | { ok: false; error: string };

export const NOT_A_MEMBER = 'Only people in the group can add its games.';
export const NAME_TAKEN = 'There’s already a game called that. Pick it from the list, or use another name.';
/** For My games, which has no list to pick from. */
export const MY_GAME_NAME_TAKEN = 'There’s already a game called that. Use another name.';
const TOO_MANY = `A group can have up to ${MAX_GROUP_GAMES} games.`;

const MAX_INDEX = MAX_TOKENS - 1;

function findMyGroup(state: AppState, me: string, groupId: string): Group | undefined {
  return state.groups.find((g) => g.id === groupId && g.memberIds.includes(me));
}

/** Library games to add: known ones the group doesn't have yet, in the order given. */
export function checkAddGames(
  state: AppState,
  me: string,
  groupId: string,
  gameIds: string[],
): Checked<{ group: Group; gameIds: string[] }> {
  const group = findMyGroup(state, me, groupId);
  if (!group) return { ok: false, error: NOT_A_MEMBER };
  const known = new Set(allGames(state).map((g) => g.id));
  const fresh = [...new Set(gameIds)].filter((id) => known.has(id) && !group.gameIds.includes(id));
  if (group.gameIds.length + fresh.length > MAX_GROUP_GAMES) return { ok: false, error: TOO_MANY };
  return { ok: true, group, gameIds: fresh };
}

const isIndex = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_INDEX;

/** A new game's rule, tidied: name and match text trimmed. With no group, it goes into the library only. */
export function checkNewGame(
  state: AppState,
  me: string,
  groupId: string | null,
  rule: NewCustomGame,
): Checked<{ rule: NewCustomGame }> {
  if (groupId !== null) {
    const group = findMyGroup(state, me, groupId);
    if (!group) return { ok: false, error: NOT_A_MEMBER };
    if (group.gameIds.length >= MAX_GROUP_GAMES) return { ok: false, error: TOO_MANY };
  }
  const name = checkGameName(rule.name);
  if (!name.ok) return name;
  if (allGames(state).some((g) => sameGameName(g.name, name.value))) return { ok: false, error: NAME_TAKEN };
  const matchText = rule.matchText.trim();
  const goodRule =
    matchText.length >= MIN_MATCH_TEXT &&
    matchText.length <= MAX_MATCH_TEXT &&
    !/\p{Cc}/u.test(matchText) &&
    (rule.direction === 'higher' || rule.direction === 'lower') &&
    isIndex(rule.scoreIndex) &&
    (rule.puzzleIndex === null || (isIndex(rule.puzzleIndex) && rule.puzzleIndex !== rule.scoreIndex));
  if (!goodRule) return { ok: false, error: 'Something about this game didn’t look right. Start again.' };
  return { ok: true, rule: { ...rule, name: name.value, matchText } };
}
