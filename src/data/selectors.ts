import { BUILTIN_GAMES } from '../games/builtins';
import { customGame } from '../games/customGame';
import type { GameDefinition } from '../games/types';
import { rankResults, type Placement } from '../ranking/rank';
import type { AppState, Group, Member, Post } from './types';

/** Every game the app knows: built-in ones plus those groups have added. */
export function allGames(state: Pick<AppState, 'customGames'>): GameDefinition[] {
  return [...BUILTIN_GAMES, ...state.customGames.map(customGame)];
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
