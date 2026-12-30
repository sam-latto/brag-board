import { createContext, useContext, type ReactNode } from 'react';
import type { NewCustomGame } from '../games/customGame';
import type { ParsedResult } from '../games/types';
import type { GroupHistory } from './history';
import { useSampleStore } from './sampleStore';
import { supabase } from './supabaseClient';
import { useSupabaseStore } from './supabaseStore';
import type { AppState, Post, PostingKeyInfo } from './types';
import type { PostRoute } from './usage';

export type SaveResult = { ok: true } | { ok: false; error: string };
export type Saved<T> = ({ ok: true } & T) | { ok: false; error: string };

export interface NewPost {
  text: string;
  result: ParsedResult;
  screenshot?: Blob;
  /** How the result got here, for the owner's counts. */
  route: PostRoute;
}

export interface GroupPreview {
  groupId: string;
  name: string;
  memberCount: number;
}

/** Someone the group's starter removed. They can't rejoin until let back in. */
export interface RemovedMember {
  memberId: string;
  name: string;
  removedAt: string;
}

/**
 * Everything screens can change. All of it is async and can fail, and screens
 * never talk to Supabase directly, so the sample store and the Supabase store
 * are interchangeable.
 */
export interface StoreActions {
  addPost(post: NewPost): Promise<SaveResult>;
  /** Counts a pasted or shared result that couldn't be read. Never sends the text. */
  countUnreadable(route: PostRoute): void;
  attachScreenshot(postId: string, screenshot: Blob): Promise<SaveResult>;
  setDisplayName(name: string): Promise<SaveResult>;
  createGroup(name: string, gameIds: string[]): Promise<Saved<{ groupId: string }>>;
  /** Looks up a group by invite code. A wrong code gives `preview: null`. */
  previewGroup(code: string): Promise<Saved<{ preview: GroupPreview | null }>>;
  joinGroup(code: string): Promise<Saved<{ groupId: string }>>;
  leaveGroup(groupId: string): Promise<SaveResult>;
  /**
   * Takes someone out of a group (only its starter can) and keeps them from
   * rejoining with the code. With `newInviteCode`, the old link and code stop working.
   */
  removeMember(groupId: string, memberId: string, newInviteCode: boolean): Promise<SaveResult>;
  /** Lets a removed person rejoin with the link or code. It doesn't add them back. */
  letBackIn(groupId: string, memberId: string): Promise<SaveResult>;
  /** The people removed from a group, newest first. Only its starter can see them. */
  getRemovedMembers(groupId: string): Promise<Saved<{ removed: RemovedMember[] }>>;
  /** How everyone in a group has finished in each game, and the records. */
  getGroupHistory(groupId: string): Promise<Saved<{ history: GroupHistory }>>;
  /**
   * One game's posts on the latest 14 days before `before` that anyone in the group
   * played. They come without screenshots.
   */
  getGameDays(groupId: string, gameId: string, before: string): Promise<Saved<{ posts: Post[] }>>;
  /** A group's posts on one day, however old. (`state.posts` holds only the last HISTORY_DAYS days.) */
  getDayPosts(groupId: string, day: string): Promise<Saved<{ posts: Post[] }>>;
  /** Adds games from the shared library to the end of a group's list. */
  addGroupGames(groupId: string, gameIds: string[]): Promise<SaveResult>;
  /** Takes games off a group's list, for everyone in it. Scores stay, and show again if a game is added back. */
  removeGroupGames(groupId: string, gameIds: string[]): Promise<SaveResult>;
  /**
   * Adds a new paste-and-tap game to the shared library, and to the group unless
   * groupId is null (while creating a group, which doesn't exist yet).
   */
  addCustomGame(rule: NewCustomGame, groupId: string | null): Promise<Saved<{ gameId: string }>>;
  /**
   * Sets the link of a game you added, or removes it (null). Everyone who plays it gets the change.
   */
  setGameLink(gameId: string, link: string | null): Promise<SaveResult>;
  /** Puts a game from the shared library on your My games page. */
  addToMyGames(gameId: string): Promise<SaveResult>;
  /** Takes a game off your My games page. Your scores stay. Posting it (if it's still read) or adding it puts it back. */
  removeFromMyGames(gameId: string): Promise<SaveResult>;
  /** Adds a new paste-and-tap game to the shared library and to your My games page, but to no group. */
  addMyCustomGame(rule: NewCustomGame): Promise<Saved<{ gameId: string }>>;
  /** Your posting key's details, or null if you haven't made one. */
  getPostingKey(): Promise<Saved<{ postingKey: PostingKeyInfo | null }>>;
  /** Saves a new posting key (made on the phone), replacing the old one. */
  setPostingKey(key: string): Promise<SaveResult>;
  /**
   * The suggested games for you, best first, without ones you've hidden or posted,
   * and the ones you've hidden with "Not interested". Games all your groups already
   * play are still included: `visibleSuggestions` drops those, as groups change.
   */
  getSuggestions(): Promise<Saved<{ order: string[]; hidden: string[] }>>;
  hideSuggestion(gameId: string): Promise<SaveResult>;
  unhideSuggestion(gameId: string): Promise<SaveResult>;
}

export interface Store {
  /** Null while the first load is in progress. */
  state: AppState | null;
  loadError: string | null;
  actions: StoreActions;
  /** Loads everything again. Resolves false if it failed. */
  refresh(): Promise<boolean>;
}

const StoreContext = createContext<Store | null>(null);

interface Props {
  children: ReactNode;
  /** The signed-in user's id (Supabase mode). */
  userId?: string;
  /** Start from this data instead of the sample data (tests). Forces sample mode. */
  initialState?: AppState;
}

export function StoreProvider({ children, userId, initialState }: Props) {
  return supabase && userId && !initialState ? (
    <SupabaseStore userId={userId}>{children}</SupabaseStore>
  ) : (
    <SampleStore initialState={initialState}>{children}</SampleStore>
  );
}

function SampleStore({ children, initialState }: { children: ReactNode; initialState?: AppState }) {
  return <StoreContext.Provider value={useSampleStore(initialState)}>{children}</StoreContext.Provider>;
}

function SupabaseStore({ children, userId }: { children: ReactNode; userId: string }) {
  return <StoreContext.Provider value={useSupabaseStore(userId)}>{children}</StoreContext.Provider>;
}

function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Store hooks must be used inside StoreProvider');
  return store;
}

/** The loaded state. Only use below a component that has checked `useStoreStatus()`. */
export function useAppState(): AppState {
  const { state } = useStore();
  if (!state) throw new Error('useAppState used before the store loaded');
  return state;
}

export function useStoreStatus(): { loaded: boolean; loadError: string | null; refresh: () => Promise<boolean> } {
  const { state, loadError, refresh } = useStore();
  return { loaded: state !== null, loadError, refresh };
}

export function useStoreActions(): StoreActions {
  return useStore().actions;
}
