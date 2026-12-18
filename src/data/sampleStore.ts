// The in-memory store used without Supabase (local trying out, and tests).
import { useMemo, useReducer, useRef } from 'react';
import { localDay } from '../lib/dates';
import { normalizeInviteCode, sampleInviteCode } from '../lib/inviteCode';
import { checkNewPost } from './posting';
import { sampleState } from './sampleData';
import { allGames } from './selectors';
import type { PostingKeyInfo, Store, StoreActions } from './store';
import type { AppState, Group, Post } from './types';
import { checkDisplayName, checkGroupName, WRONG_INVITE_CODE } from './validation';

export type Action =
  | { type: 'add-post'; post: Post }
  | { type: 'set-screenshot'; postId: string; screenshotUrl: string }
  | { type: 'set-name'; memberId: string; name: string }
  | { type: 'add-group'; group: Group }
  | { type: 'join-group'; groupId: string; memberId: string }
  | { type: 'leave-group'; groupId: string; memberId: string };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'add-post':
      return { ...state, posts: [...state.posts, action.post] };
    case 'set-screenshot':
      return {
        ...state,
        posts: state.posts.map((p) => (p.id === action.postId ? { ...p, screenshotUrl: action.screenshotUrl } : p)),
      };
    case 'set-name': {
      const exists = state.members.some((m) => m.id === action.memberId);
      return {
        ...state,
        members: exists
          ? state.members.map((m) => (m.id === action.memberId ? { ...m, name: action.name } : m))
          : [...state.members, { id: action.memberId, name: action.name }],
      };
    }
    case 'add-group':
      return { ...state, groups: [...state.groups, action.group] };
    case 'join-group':
      return {
        ...state,
        groups: state.groups.map((g) =>
          g.id === action.groupId && !g.memberIds.includes(action.memberId)
            ? { ...g, memberIds: [...g.memberIds, action.memberId] }
            : g,
        ),
      };
    case 'leave-group':
      // Like the server, a group nobody is left in is deleted.
      return {
        ...state,
        groups: state.groups
          .map((g) =>
            g.id === action.groupId ? { ...g, memberIds: g.memberIds.filter((id) => id !== action.memberId) } : g,
          )
          .filter((g) => g.memberIds.length > 0),
      };
  }
}

// Stand-in for uploading to storage: a URL that works only in this browser tab.
const storeScreenshot = (blob: Blob) => URL.createObjectURL(blob);

export function useSampleStore(initialState?: AppState): Store {
  const [state, dispatch] = useReducer(reducer, initialState ?? sampleState());
  const me = state.currentMemberId;
  // Sample mode has no server: the key's details live here, and it's never "used".
  const postingKey = useRef<PostingKeyInfo | null>(null);

  const actions = useMemo<StoreActions>(() => {
    const findByCode = (code: string) => {
      const normalized = normalizeInviteCode(code);
      return normalized ? state.groups.find((g) => g.inviteCode === normalized) : undefined;
    };
    return {
      async addPost({ text, result, screenshot }) {
        const game = allGames(state).find((g) => g.id === result.gameId);
        if (!game) return { ok: false, error: 'Unknown game.' };
        const check = checkNewPost(state, me, game, result, localDay());
        if (!check.ok) return check;
        dispatch({
          type: 'add-post',
          post: {
            id: crypto.randomUUID(),
            memberId: me,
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
        if (!post || post.memberId !== me) {
          return { ok: false, error: 'You can only add a screenshot to your own score.' };
        }
        dispatch({ type: 'set-screenshot', postId, screenshotUrl: storeScreenshot(screenshot) });
        return { ok: true };
      },
      async setDisplayName(name) {
        const checked = checkDisplayName(name);
        if (!checked.ok) return checked;
        dispatch({ type: 'set-name', memberId: me, name: checked.value });
        return { ok: true };
      },
      async createGroup(name, gameIds) {
        const checked = checkGroupName(name);
        if (!checked.ok) return checked;
        const group: Group = {
          id: crypto.randomUUID(),
          name: checked.value,
          inviteCode: sampleInviteCode(),
          memberIds: [me],
          gameIds: gameIds.filter((id) => allGames(state).some((g) => g.id === id)),
        };
        dispatch({ type: 'add-group', group });
        return { ok: true, groupId: group.id };
      },
      async previewGroup(code) {
        const group = findByCode(code);
        return {
          ok: true,
          preview: group ? { groupId: group.id, name: group.name, memberCount: group.memberIds.length } : null,
        };
      },
      async joinGroup(code) {
        const group = findByCode(code);
        if (!group) return { ok: false, error: WRONG_INVITE_CODE };
        dispatch({ type: 'join-group', groupId: group.id, memberId: me });
        return { ok: true, groupId: group.id };
      },
      async leaveGroup(groupId) {
        dispatch({ type: 'leave-group', groupId, memberId: me });
        return { ok: true };
      },
      async getPostingKey() {
        return { ok: true, postingKey: postingKey.current };
      },
      async setPostingKey(key) {
        postingKey.current = { last4: key.slice(-4), createdAt: new Date().toISOString(), lastUsedAt: null };
        return { ok: true };
      },
    };
  }, [state, me]);

  return { state, loadError: null, actions, refresh: async () => true };
}
