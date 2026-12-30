// The in-memory store used without Supabase (local trying out, and tests).
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { localDay } from '../lib/dates';
import { normalizeInviteCode, sampleInviteCode } from '../lib/inviteCode';
import { checkAddGames, checkNewGame, checkRemoveGames, checkSetGameLink } from './groupGames';
import { checkRemoveMember, checkStarter, REMOVED_FROM_GROUP } from './members';
import { checkNewPost } from './posting';
import { olderSamplePosts, sampleState } from './sampleData';
import { gameDays, groupHistory, groupPosts } from './sampleHistory';
import { allGames, myGroups } from './selectors';
import type { Store, StoreActions } from './store';
import type { CustomGameRule } from '../games/customGame';
import { EXAMPLE_GAMES, EXAMPLE_SUGGESTIONS, SUGGESTIONS } from '../games/suggestions';
import type { AppState, Group, Post, PostingKeyInfo } from './types';
import { checkDisplayName, checkGroupName, WRONG_INVITE_CODE } from './validation';

export type Action =
  | { type: 'add-post'; post: Post }
  | { type: 'set-screenshot'; postId: string; screenshotUrl: string }
  | { type: 'set-name'; memberId: string; name: string }
  | { type: 'add-group'; group: Group }
  | { type: 'join-group'; groupId: string; memberId: string }
  | { type: 'leave-group'; groupId: string; memberId: string }
  | { type: 'remove-member'; groupId: string; memberId: string; inviteCode: string }
  | { type: 'add-group-games'; groupId: string; gameIds: string[] }
  | { type: 'remove-group-games'; groupId: string; gameIds: string[] }
  | { type: 'add-custom-game'; groupId: string | null; rule: CustomGameRule; isMine: boolean }
  | { type: 'set-game-link'; gameId: string; url: string | null }
  | { type: 'add-my-game'; gameId: string }
  | { type: 'remove-my-game'; gameId: string }
  | { type: 'set-posting-key'; postingKey: PostingKeyInfo };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'add-post':
      // Like the server, posting a game puts it on your My games page.
      return {
        ...(action.post.memberId === state.currentMemberId ? addMyGame(state, action.post.result.gameId) : state),
        posts: [...state.posts, action.post],
      };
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
            ? {
                ...g,
                memberIds: [...g.memberIds, action.memberId],
                joinedAt: { ...g.joinedAt, [action.memberId]: new Date().toISOString() },
              }
            : g,
        ),
      };
    case 'remove-member':
      return {
        ...state,
        groups: state.groups.map((g) =>
          g.id === action.groupId
            ? { ...g, inviteCode: action.inviteCode, memberIds: g.memberIds.filter((id) => id !== action.memberId) }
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
    case 'add-group-games':
      return addToGroup(state, action.groupId, action.gameIds);
    case 'remove-group-games':
      return {
        ...state,
        groups: state.groups.map((g) =>
          g.id === action.groupId ? { ...g, gameIds: g.gameIds.filter((id) => !action.gameIds.includes(id)) } : g,
        ),
      };
    case 'add-custom-game': {
      const withGame = {
        ...state,
        customGames: [...state.customGames, action.rule],
        addedGameIds: action.isMine ? [...state.addedGameIds, action.rule.id] : state.addedGameIds,
      };
      return action.groupId === null ? withGame : addToGroup(withGame, action.groupId, [action.rule.id]);
    }
    case 'set-game-link':
      return {
        ...state,
        customGames: state.customGames.map((g) => (g.id === action.gameId ? { ...g, url: action.url } : g)),
      };
    case 'add-my-game':
      return addMyGame(state, action.gameId);
    case 'remove-my-game':
      return { ...state, myGameIds: state.myGameIds.filter((id) => id !== action.gameId) };
    case 'set-posting-key':
      return { ...state, postingKey: action.postingKey };
  }
}

function addMyGame(state: AppState, gameId: string): AppState {
  return state.myGameIds.includes(gameId) ? state : { ...state, myGameIds: [...state.myGameIds, gameId] };
}

function addToGroup(state: AppState, groupId: string, gameIds: string[]): AppState {
  return {
    ...state,
    groups: state.groups.map((g) =>
      g.id === groupId ? { ...g, gameIds: [...g.gameIds, ...gameIds.filter((id) => !g.gameIds.includes(id))] } : g,
    ),
  };
}

const NOT_IN_GROUP = { ok: false, error: 'You’re not in this group.' } as const;

// Stand-in for uploading to storage: a URL that works only in this browser tab.
const storeScreenshot = (blob: Blob) => URL.createObjectURL(blob);

export function useSampleStore(initialState?: AppState): Store {
  const [state, dispatch] = useReducer(reducer, null, () => initialState ?? sampleState());
  const me = state.currentMemberId;
  // Posts from before the days in the state, which only a group's history shows.
  const [olderPosts] = useState(() => (initialState ? [] : olderSamplePosts()));
  const hiddenSuggestions = useRef<string[]>([]);
  // Who was removed from which group, kept out of joining again until let back in.
  const removals = useRef<{ groupId: string; memberId: string; removedAt: string }[]>([]);
  // The state with every change made so far, even before React re-renders. Screens
  // sometimes make several changes in a row (a new game, then a group with it), and
  // each needs to see the ones before.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const actions = useMemo<StoreActions>(() => {
    const apply = (action: Action) => {
      latest.current = reducer(latest.current, action);
      dispatch(action);
    };
    const findByCode = (code: string) => {
      const normalized = normalizeInviteCode(code);
      return normalized ? state.groups.find((g) => g.inviteCode === normalized) : undefined;
    };
    const findMyGroup = (groupId: string) => myGroups(state).find((g) => g.id === groupId);
    const everyPost = [...olderPosts, ...state.posts];
    const isRemoved = (groupId: string) => removals.current.some((r) => r.groupId === groupId && r.memberId === me);
    return {
      countUnreadable() {},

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
          gameIds: gameIds.filter((id) => allGames(latest.current).some((g) => g.id === id)),
          createdBy: me,
          joinedAt: { [me]: new Date().toISOString() },
        };
        apply({ type: 'add-group', group });
        return { ok: true, groupId: group.id };
      },
      async previewGroup(code) {
        const group = findByCode(code);
        if (group && isRemoved(group.id)) return { ok: false, error: REMOVED_FROM_GROUP };
        return {
          ok: true,
          preview: group ? { groupId: group.id, name: group.name, memberCount: group.memberIds.length } : null,
        };
      },
      async joinGroup(code) {
        const group = findByCode(code);
        if (!group) return { ok: false, error: WRONG_INVITE_CODE };
        if (isRemoved(group.id)) return { ok: false, error: REMOVED_FROM_GROUP };
        dispatch({ type: 'join-group', groupId: group.id, memberId: me });
        return { ok: true, groupId: group.id };
      },
      async leaveGroup(groupId) {
        dispatch({ type: 'leave-group', groupId, memberId: me });
        return { ok: true };
      },
      async removeMember(groupId, memberId, newInviteCode) {
        const check = checkRemoveMember(state, me, groupId, memberId);
        if (!check.ok) return check;
        removals.current = [
          { groupId, memberId, removedAt: new Date().toISOString() },
          ...removals.current.filter((r) => !(r.groupId === groupId && r.memberId === memberId)),
        ];
        const inviteCode = newInviteCode ? sampleInviteCode() : check.group.inviteCode;
        dispatch({ type: 'remove-member', groupId, memberId, inviteCode });
        return { ok: true };
      },
      async letBackIn(groupId, memberId) {
        const check = checkStarter(state, me, groupId);
        if (!check.ok) return check;
        removals.current = removals.current.filter((r) => !(r.groupId === groupId && r.memberId === memberId));
        return { ok: true };
      },
      async getRemovedMembers(groupId) {
        const check = checkStarter(state, me, groupId);
        if (!check.ok) return check;
        const removed = removals.current
          .filter((r) => r.groupId === groupId)
          .map((r) => ({
            memberId: r.memberId,
            name: state.members.find((m) => m.id === r.memberId)?.name ?? '',
            removedAt: r.removedAt,
          }));
        return { ok: true, removed };
      },
      async getGroupHistory(groupId) {
        const group = findMyGroup(groupId);
        if (!group) return NOT_IN_GROUP;
        return { ok: true, history: groupHistory(everyPost, group, allGames(state), localDay()) };
      },
      async getGameDays(groupId, gameId, before) {
        const group = findMyGroup(groupId);
        return group ? { ok: true, posts: gameDays(everyPost, group, gameId, before) } : NOT_IN_GROUP;
      },
      async getDayPosts(groupId, day) {
        const group = findMyGroup(groupId);
        if (!group) return NOT_IN_GROUP;
        return { ok: true, posts: groupPosts(everyPost, group).filter((p) => p.day === day) };
      },
      async addGroupGames(groupId, gameIds) {
        // A made-up suggested game joins the sample library when it's first added to a group.
        const newExamples = EXAMPLE_GAMES.filter(
          (rule) => gameIds.includes(rule.id) && !latest.current.customGames.some((r) => r.id === rule.id),
        );
        const withExamples = { ...latest.current, customGames: [...latest.current.customGames, ...newExamples] };
        const check = checkAddGames(withExamples, me, groupId, gameIds);
        if (!check.ok) return check;
        for (const rule of newExamples) apply({ type: 'add-custom-game', groupId: null, rule, isMine: false });
        apply({ type: 'add-group-games', groupId, gameIds: check.gameIds });
        return { ok: true };
      },
      async removeGroupGames(groupId, gameIds) {
        const check = checkRemoveGames(latest.current, me, groupId);
        if (!check.ok) return check;
        apply({ type: 'remove-group-games', groupId, gameIds });
        return { ok: true };
      },
      async addCustomGame(rule, groupId) {
        const check = checkNewGame(latest.current, me, groupId, rule);
        if (!check.ok) return check;
        const id = crypto.randomUUID();
        apply({ type: 'add-custom-game', groupId, rule: { ...check.rule, id }, isMine: true });
        return { ok: true, gameId: id };
      },
      async setGameLink(gameId, link) {
        const check = checkSetGameLink(latest.current, gameId, link);
        if (!check.ok) return check;
        apply({ type: 'set-game-link', gameId, url: check.url });
        return { ok: true };
      },
      async addToMyGames(gameId) {
        if (!allGames(latest.current).some((g) => g.id === gameId)) return { ok: false, error: 'Unknown game.' };
        apply({ type: 'add-my-game', gameId });
        return { ok: true };
      },
      async removeFromMyGames(gameId) {
        apply({ type: 'remove-my-game', gameId });
        return { ok: true };
      },
      async addMyCustomGame(rule) {
        const check = checkNewGame(latest.current, me, null, rule);
        if (!check.ok) return check;
        const id = crypto.randomUUID();
        apply({ type: 'add-custom-game', groupId: null, rule: { ...check.rule, id }, isMine: true });
        apply({ type: 'add-my-game', gameId: id });
        return { ok: true, gameId: id };
      },
      async getPostingKey() {
        return { ok: true, postingKey: latest.current.postingKey ?? null };
      },
      async setPostingKey(key) {
        // Sample mode has no server, so the key is never "used".
        const postingKey = { last4: key.slice(-4), createdAt: new Date().toISOString(), lastUsedAt: null };
        apply({ type: 'set-posting-key', postingKey });
        return { ok: true };
      },
      async getSuggestions() {
        // The made-up picks first, so there's something to try in the sample data.
        const posted = new Set(latest.current.posts.filter((p) => p.memberId === me).map((p) => p.result.gameId));
        const hidden = hiddenSuggestions.current;
        const order = [...EXAMPLE_SUGGESTIONS, ...SUGGESTIONS]
          .map((s) => s.gameId)
          .filter((id) => !posted.has(id) && !hidden.includes(id));
        return { ok: true, order, hidden: [...hidden] };
      },
      async hideSuggestion(gameId) {
        if (!hiddenSuggestions.current.includes(gameId)) hiddenSuggestions.current.push(gameId);
        return { ok: true };
      },
      async unhideSuggestion(gameId) {
        hiddenSuggestions.current = hiddenSuggestions.current.filter((id) => id !== gameId);
        return { ok: true };
      },
    };
  }, [state, me, olderPosts]);

  return { state, loadError: null, actions, refresh: async () => true };
}
