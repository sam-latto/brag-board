import type { CustomGameRule } from '../games/customGame';
import type { ParsedResult } from '../games/types';

export interface Member {
  id: string;
  name: string;
}

export interface Group {
  id: string;
  name: string;
  /** Shown to members so they can invite friends. */
  inviteCode: string;
  memberIds: string[];
  /** Games shown in this group's grid, in order: built-in ids or custom rule ids. */
  gameIds: string[];
  /** Who started the group. Only they can remove people. Missing if their account is gone. */
  createdBy?: string;
  /** When each member joined (ISO time), by member id. */
  joinedAt?: Record<string, string>;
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
  /** The signed-in person. They may not be in `members` yet if they haven't picked a display name. */
  currentMemberId: string;
  members: Member[];
  groups: Group[];
  customGames: CustomGameRule[];
  /** Games saved to your My games page. Ones in your loaded posts show there too (see myGames). */
  myGameIds: string[];
  posts: Post[];
}
