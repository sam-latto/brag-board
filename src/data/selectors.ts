import { BUILTIN_GAMES } from '../games/builtins';
import { customGame, type CustomGameRule } from '../games/customGame';
import { parseShare } from '../games/parseShare';
import type { GameDefinition } from '../games/types';
import { rankResults, type Placement } from '../ranking/rank';
import type { AppState, Group, Member, Post } from './types';

/** Every game the app knows: built-in ones plus those groups have added. */
export function allGames(state: Pick<AppState, 'customGames'>): GameDefinition[] {
  return [...BUILTIN_GAMES, ...state.customGames.map(customGame)];
}

const mostSpecificFirst = (rules: CustomGameRule[]) =>
  [...rules].sort((a, b) => b.matchText.length - a.matchText.length);

/**
 * The games a result you post is read against: built-in games first, then the
 * custom games your groups play, the most specific match text first. Other
 * groups' custom games are left out, so nobody can add a broadly matching game
 * to the library and take over results meant for yours.
 */
export function postableGames(state: AppState): GameDefinition[] {
  const played = new Set(myGroups(state).flatMap((g) => g.gameIds));
  return [...BUILTIN_GAMES, ...mostSpecificFirst(state.customGames.filter((r) => played.has(r.id))).map(customGame)];
}

/**
 * The library game a sample for a new game is already from, if any. A custom game
 * counts only if it's at least as specific as the new one would be (its match text
 * is as long), so a broad game someone else added can't stop a new one being set up.
 */
export function knownGameFor(
  state: Pick<AppState, 'customGames'>,
  sample: string,
  matchText: string | null,
): GameDefinition | undefined {
  const specific = state.customGames.filter((r) => r.matchText.length >= (matchText?.length ?? 0));
  const games = [...BUILTIN_GAMES, ...mostSpecificFirst(specific).map(customGame)];
  const outcome = parseShare(sample, games);
  return outcome.ok ? games.find((g) => g.id === outcome.result.gameId) : undefined;
}

/** A group's games, in the group's order. */
export function groupGames(state: AppState, group: Group): GameDefinition[] {
  const byId = new Map(allGames(state).map((g) => [g.id, g]));
  return group.gameIds.flatMap((id) => byId.get(id) ?? []);
}

/** The groups the current user belongs to. */
export function myGroups(state: AppState): Group[] {
  return state.groups.filter((g) => g.memberIds.includes(state.currentMemberId));
}

/** A group's members, with the current user first. */
export function groupMembers(state: AppState, group: Group): Member[] {
  return group.memberIds
    .flatMap((id) => state.members.find((m) => m.id === id) ?? [])
    .sort((a, b) => Number(b.id === state.currentMemberId) - Number(a.id === state.currentMemberId));
}

export interface BoardEntry {
  member: Member;
  post?: Post;
  placement?: Placement;
}

/** One game's results for one day within a group: every member, with their post and place if they played. */
export function gameBoard(state: AppState, group: Group, game: GameDefinition, day: string): BoardEntry[] {
  const members = groupMembers(state, group);
  const memberIds = new Set(members.map((m) => m.id));
  const posts = new Map(
    state.posts
      .filter((p) => p.day === day && p.result.gameId === game.id && memberIds.has(p.memberId))
      .map((p) => [p.memberId, p]),
  );
  const placements = rankResults(
    [...posts.values()].map((p) => ({ memberId: p.memberId, value: p.result.value, failed: p.result.failed })),
    game.direction,
  );
  return members.map((member) => ({
    member,
    post: posts.get(member.id),
    placement: placements.get(member.id),
  }));
}

/** Whether you've posted any score on this day. */
export function hasPostedOn(state: AppState, day: string): boolean {
  return state.posts.some((p) => p.memberId === state.currentMemberId && p.day === day);
}

/** Whether you have a post in the loaded history (the last HISTORY_DAYS days), not ever. */
export function hasRecentPost(state: AppState): boolean {
  return state.posts.some((p) => p.memberId === state.currentMemberId);
}
