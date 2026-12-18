import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import type { ParsedResult } from '../games/types';
import { localDay } from '../lib/dates';
import { checkNewPost } from './posting';
import { sampleState } from './sampleData';
import { allGames } from './selectors';
import type { AppState, Post } from './types';

export type Action =
  { type: 'add-post'; post: Post } | { type: 'set-screenshot'; postId: string; screenshotUrl: string };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'add-post':
      return { ...state, posts: [...state.posts, action.post] };
    case 'set-screenshot':
      return {
        ...state,
        posts: state.posts.map((p) => (p.id === action.postId ? { ...p, screenshotUrl: action.screenshotUrl } : p)),
      };
  }
}

export type SaveResult = { ok: true } | { ok: false; error: string };

export interface NewPost {
  text: string;
  result: ParsedResult;
  screenshot?: Blob;
}

/**
 * Everything screens can change. These are async and can fail so that the
 * in-memory version can be swapped for Supabase without touching the screens.
 */
export interface StoreActions {
  addPost(post: NewPost): Promise<SaveResult>;
  attachScreenshot(postId: string, screenshot: Blob): Promise<SaveResult>;
}

// Stand-in for uploading to storage: a URL that works only in this browser tab.
const storeScreenshot = (blob: Blob) => URL.createObjectURL(blob);

const StateContext = createContext<AppState | null>(null);
const ActionsContext = createContext<StoreActions | null>(null);

export function StoreProvider({ children, initialState }: { children: ReactNode; initialState?: AppState }) {
  const [state, dispatch] = useReducer(reducer, initialState ?? sampleState());

  const actions = useMemo<StoreActions>(
    () => ({
      async addPost({ text, result, screenshot }) {
        const game = allGames(state).find((g) => g.id === result.gameId);
        if (!game) return { ok: false, error: 'Unknown game.' };
        const check = checkNewPost(state, state.currentMemberId, game, result, localDay());
        if (!check.ok) return check;
        dispatch({
          type: 'add-post',
          post: {
            id: crypto.randomUUID(),
            memberId: state.currentMemberId,
            day: check.day,
            postedAt: new Date().toISOString(),
            text,
            result,
            screenshotUrl: screenshot && storeScreenshot(screenshot),
          },
        });
        return { ok: true };
      },
      async attachScreenshot(postId, screenshot) {
        const post = state.posts.find((p) => p.id === postId);
        if (!post || post.memberId !== state.currentMemberId) {
          return { ok: false, error: 'You can only add a screenshot to your own score.' };
        }
        dispatch({ type: 'set-screenshot', postId, screenshotUrl: storeScreenshot(screenshot) });
        return { ok: true };
      },
    }),
    [state],
  );

  return (
    <StateContext.Provider value={state}>
      <ActionsContext.Provider value={actions}>{children}</ActionsContext.Provider>
    </StateContext.Provider>
  );
}

export function useAppState(): AppState {
  const state = useContext(StateContext);
  if (!state) throw new Error('useAppState must be used inside StoreProvider');
  return state;
}

export function useStoreActions(): StoreActions {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error('useStoreActions must be used inside StoreProvider');
  return actions;
}
