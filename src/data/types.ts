import type { CustomGameRule } from '../games/customGame';
import type { ParsedResult } from '../games/types';

export interface Member {
  id: string;
  name: string;
}

export interface Group {
  id: string;
  name: string;
  memberIds: string[];
  /** Games shown in this group's grid, in order: built-in ids or custom rule ids. */
  gameIds: string[];
}

/** One member's result for one puzzle. It shows in every group the member belongs to. */
export interface Post {
  id: string;
  memberId: string;
  /** Local day it was posted (YYYY-MM-DD). The grid groups posts by this. */
  day: string;
  postedAt: string;
  /** The shared result as pasted, shown as plain text in the game detail view. */
  text: string;
  result: ParsedResult;
  screenshotUrl?: string;
}

export interface AppState {
  currentMemberId: string;
  members: Member[];
  groups: Group[];
  customGames: CustomGameRule[];
  posts: Post[];
}
