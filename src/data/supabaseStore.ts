// The store backed by Supabase. Row Level Security on the server decides what
// each person can see and change; the checks here only give friendlier messages.
import type { PostgrestError } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { CustomGameRule } from '../games/customGame';
import { parseShare } from '../games/parseShare';
import type { Direction, ParsedResult } from '../games/types';
import { addDays, fromDay, localDay } from '../lib/dates';
import { normalizeInviteCode } from '../lib/inviteCode';
import { canUseShareMenu } from '../lib/shareMenu';
import { checkAddGames, checkNewGame, checkRemoveGames, checkSetGameLink, NAME_TAKEN } from './groupGames';
import type { Finishes, GroupHistory } from './history';
import { useKnownPostingKey } from './knownPostingKey';
import { checkRemoveMember, checkStarter } from './members';
import { checkNewPost } from './posting';
import { useRefreshingState } from './refreshingState';
import { allGames } from './selectors';
import type { Store, StoreActions } from './store';
import { supabase } from './supabaseClient';
import type { AppState, Group, Post, PostingKeyInfo } from './types';
import { recordEvent, useRecordOpens } from './usage';
import { checkDisplayName, checkGroupName, HISTORY_DAYS, WRONG_INVITE_CODE } from './validation';

const SIGNED_URL_SECONDS = 60 * 60;
const SCREENSHOTS = 'screenshots';
/** How long the first load waits to hear about the posting key. */
const KEY_WAIT_MS = 2000;

// Row shapes as selected below. They mirror the tables in
// supabase/migrations/20261218000000_initial_schema.sql; keep them in step.
// (direction is limited to 'higher' | 'lower' by a check constraint there.)
interface PostRow {
  id: string;
  member_id: string;
  game_id: string;
  puzzle_id: string;
  day: string;
  value: number | null;
  failed: boolean;
  text: string;
  screenshot_path: string | null;
  posted_at: string;
}

interface GroupRow {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
  group_members: { member_id: string; joined_at: string }[];
  group_games: { game_id: string; position: number }[];
}

interface GameRow {
  id: string;
  name: string;
  direction: Direction;
  match_text: string;
  score_index: number;
  puzzle_index: number | null;
  url: string | null;
  created_at: string;
}

/** What group_history() returns (migration 20261229000000_average_scores.sql). */
interface HistoryRow {
  finishes: (Omit<Finishes, 'gameId' | 'memberId' | 'scoreDays' | 'averageScore'> & {
    game_id: string;
    member_id: string;
    score_days: number;
    average_score: number | null;
  })[];
  records: { game_id: string; score_count: number; holders: PostRow[] }[];
  first_days: Record<string, string>;
}

const FAILED_TO_SAVE = 'Couldn’t save. Check your connection and try again.';
const LOAD_FAILED = 'Couldn’t load your groups. Check your connection and try again.';
const HISTORY_FAILED = 'Couldn’t load the history. Check your connection and try again.';
const UNIQUE_VIOLATION = '23505';

/**
 * Passes on the server's own messages meant for people (lockout, posting day,
 * removing people: see members.ts); hides the rest.
 */
function friendlyError(error: PostgrestError | null, fallback = FAILED_TO_SAVE): string {
  const message = error?.message ?? '';
  return /Too many tries|Only today|possible score|possible puzzle|another day|can be failed|up to \d+ (new )?(groups|games)|already a game called|letters, numbers and spaces|You were removed|changed links a lot|Only the person who started|can’t remove the person|not in this group/.test(
    message,
  )
    ? message
    : fallback;
}

/**
 * Whether a refused save means something is broken, for the owner's counts. Limits, old
 * puzzles and being removed are the app working as it should. An "impossible" score isn't:
 * our own score reader accepted it, so the reader and the database disagree.
 */
function isBroken(error: PostgrestError | null): boolean {
  return (
    friendlyError(error) === FAILED_TO_SAVE ||
    /possible (score|puzzle)|can be failed|another day/.test(error?.message ?? '')
  );
}

/**
 * Rebuilds how a post's score is shown from its shared text, so parser fixes
 * reach old posts. The stored value and fail flag are what count for ranking.
 */
function resultFor(row: PostRow, state: Pick<AppState, 'customGames'>): ParsedResult {
  const games = allGames(state).filter((g) => g.id === row.game_id);
  const outcome = parseShare(row.text, games, fromDay(row.day));
  const display = outcome.ok ? outcome.result.display : { main: row.failed ? 'X' : String(row.value ?? '') };
  return {
    gameId: row.game_id,
    puzzleId: row.puzzle_id,
    value: row.value === null ? null : Number(row.value),
    failed: row.failed,
    display,
    note: outcome.ok ? outcome.result.note : undefined,
  };
}

function toPost(row: PostRow, state: Pick<AppState, 'customGames'>, screenshotUrl?: string): Post {
  return {
    id: row.id,
    memberId: row.member_id,
    day: row.day,
    postedAt: row.posted_at,
    text: row.text,
    result: resultFor(row, state),
    screenshotUrl,
  };
}

/** Turns rows into posts, with links to their screenshots. */
async function toPostsWithScreenshots(rows: PostRow[], state: Pick<AppState, 'customGames'>): Promise<Post[]> {
  if (!supabase) throw new Error('Supabase is not configured');
  const paths = rows.flatMap((p) => p.screenshot_path ?? []);
  // If signing fails the posts still load, just without their screenshots.
  const signed = paths.length
    ? await supabase.storage.from(SCREENSHOTS).createSignedUrls(paths, SIGNED_URL_SECONDS)
    : { data: [], error: null };
  if (signed.error) console.warn('Couldn’t load screenshots', signed.error.message);
  const urlFor = new Map((signed.data ?? []).flatMap((s) => (s.signedUrl && s.path ? [[s.path, s.signedUrl]] : [])));
  return rows.map((row) => toPost(row, state, row.screenshot_path ? urlFor.get(row.screenshot_path) : undefined));
}

function toHistory(row: HistoryRow, state: Pick<AppState, 'customGames'>): GroupHistory {
  return {
    finishes: row.finishes.map(({ game_id, member_id, score_days, average_score, ...rest }) => ({
      ...rest,
      gameId: game_id,
      memberId: member_id,
      scoreDays: score_days,
      averageScore: average_score,
    })),
    records: row.records.map((r) => ({
      gameId: r.game_id,
      scoreCount: r.score_count,
      holders: r.holders.map((row) => toPost(row, state)),
    })),
    firstDays: row.first_days,
  };
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchPostingKey(): Promise<{ postingKey: PostingKeyInfo | null } | { error: PostgrestError }> {
  if (!supabase) throw new Error('Supabase is not configured');
  const { data, error } = await supabase.rpc('my_posting_key');
  if (error) return { error };
  // my_posting_key returns a table: one row if you have a key, none if not.
  const row = (data as { last4: string; created_at: string; last_used_at: string | null }[] | null)?.[0];
  return { postingKey: row ? { last4: row.last4, createdAt: row.created_at, lastUsedAt: row.last_used_at } : null };
}

async function load(userId: string): Promise<AppState> {
  if (!supabase) throw new Error('Supabase is not configured');
  const since = addDays(localDay(), -HISTORY_DAYS);
  const [profiles, groups, games, posts, mine, added] = await Promise.all([
    supabase.from('profiles').select('id, display_name'),
    supabase
      .from('groups')
      .select('id, name, invite_code, created_by, group_members(member_id, joined_at), group_games(game_id, position)'),
    supabase
      .from('games')
      .select('id, name, direction, match_text, score_index, puzzle_index, url, created_at')
      .eq('kind', 'custom'),
    supabase
      .from('posts')
      .select('id, member_id, game_id, puzzle_id, day, value, failed, text, screenshot_path, posted_at')
      .gte('day', since),
    supabase.from('my_games').select('game_id'),
    supabase.rpc('my_added_games'),
  ]);
  const error = profiles.error ?? groups.error ?? games.error ?? posts.error ?? mine.error ?? added.error;
  if (error) throw error;

  // Oldest first, so the library lists games in the order they were added.
  const gameRows = [...(games.data as GameRow[])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const customGames: CustomGameRule[] = gameRows.map((g) => ({
    id: g.id,
    name: g.name,
    direction: g.direction,
    matchText: g.match_text,
    scoreIndex: g.score_index,
    puzzleIndex: g.puzzle_index,
    url: g.url,
  }));

  return {
    currentMemberId: userId,
    members: (profiles.data as { id: string; display_name: string }[]).map((p) => ({ id: p.id, name: p.display_name })),
    groups: (groups.data as GroupRow[]).map((g): Group => ({
      id: g.id,
      name: g.name,
      inviteCode: g.invite_code,
      memberIds: [...g.group_members].sort((a, b) => a.joined_at.localeCompare(b.joined_at)).map((m) => m.member_id),
      gameIds: [...g.group_games].sort((a, b) => a.position - b.position).map((x) => x.game_id),
      createdBy: g.created_by ?? undefined,
      joinedAt: Object.fromEntries(g.group_members.map((m) => [m.member_id, m.joined_at])),
    })),
    customGames,
    // my_added_games returns a table of game ids (migration 20261224000200_game_links.sql).
    addedGameIds: (added.data as { game_id: string }[]).map((r) => r.game_id),
    myGameIds: (mine.data as { game_id: string }[]).map((r) => r.game_id),
    posts: await toPostsWithScreenshots(posts.data as PostRow[], { customGames }),
  };
}

export function useSupabaseStore(userId: string): Store {
  const { knownKey, checkKey, keyMade } = useKnownPostingKey(fetchPostingKey);
  const hasLoaded = useRef(false);
  const loadAll = useCallback(async () => {
    // Only the first load waits for the posting key, and not for long, so the board opens with or
    // without its setup card. Later answers show whenever they come. A failed check does no harm.
    const keyCheck = canUseShareMenu()
      ? checkKey().then(
          () => undefined,
          () => undefined,
        )
      : undefined;
    const [loaded] = await Promise.all([
      load(userId),
      hasLoaded.current ? undefined : Promise.race([keyCheck, wait(KEY_WAIT_MS)]),
    ]);
    hasLoaded.current = true;
    return loaded;
  }, [userId, checkKey]);
  const { state, loadError, reload } = useRefreshingState(loadAll, LOAD_FAILED);

  useRecordOpens();
  useEffect(() => {
    if (loadError) recordEvent('load-failed');
  }, [loadError]);

  const actions = useMemo<StoreActions>(() => {
    const db = supabase;
    if (!db) throw new Error('Supabase is not configured');

    /** Uploads (or replaces) a post's screenshot. Returns false if it didn't save. */
    const uploadScreenshot = async (postId: string, screenshot: Blob): Promise<boolean> => {
      const path = `${userId}/${postId}.jpg`;
      const bucket = db.storage.from(SCREENSHOTS);
      const upload = await bucket.upload(path, screenshot, { contentType: 'image/jpeg', upsert: true });
      if (upload.error) {
        recordEvent('screenshot-failed');
        return false;
      }
      const update = await db.from('posts').update({ screenshot_path: path }).eq('id', postId);
      if (!update.error) return true;
      recordEvent('screenshot-failed');
      await bucket.remove([path]); // Don't leave a file no post points to.
      return false;
    };

    return {
      countUnreadable: (route) => recordEvent('unreadable', { route }),

      async addPost({ text, result, screenshot, route }) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const game = allGames(state).find((g) => g.id === result.gameId);
        if (!game) return { ok: false, error: 'Unknown game.' };
        const check = checkNewPost(state, userId, game, result, localDay());
        if (!check.ok) return check;
        const { data, error } = await db
          .from('posts')
          .insert({
            game_id: result.gameId,
            puzzle_id: result.puzzleId,
            day: check.day,
            value: result.value,
            failed: result.failed,
            text,
          })
          .select('id')
          .single();
        if (error?.code === UNIQUE_VIOLATION) return { ok: false, error: 'You’ve already posted that.' };
        const counted = { route, game: result.gameId };
        if (error || !data) {
          if (isBroken(error)) recordEvent('post-failed', counted);
          return { ok: false, error: friendlyError(error) };
        }
        recordEvent('posted', counted);
        const screenshotSaved = screenshot ? await uploadScreenshot(String(data.id), screenshot) : true;
        await reload();
        return screenshotSaved
          ? { ok: true }
          : { ok: false, error: 'Your score is posted, but the screenshot didn’t upload. Add it again from the game.' };
      },

      async attachScreenshot(postId, screenshot) {
        const post = state?.posts.find((p) => p.id === postId);
        if (!post || post.memberId !== userId) {
          return { ok: false, error: 'You can only add a screenshot to your own score.' };
        }
        const saved = await uploadScreenshot(postId, screenshot);
        await reload();
        return saved ? { ok: true } : { ok: false, error: 'The screenshot didn’t upload. Try again.' };
      },

      async setDisplayName(name) {
        const checked = checkDisplayName(name);
        if (!checked.ok) return checked;
        const { error } = await db.from('profiles').upsert({ id: userId, display_name: checked.value });
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async createGroup(name, gameIds) {
        const checked = checkGroupName(name);
        if (!checked.ok) return checked;
        const { data, error } = await db.rpc('create_group', { group_name: checked.value, game_ids: gameIds });
        if (error || typeof data !== 'string') {
          if (isBroken(error)) recordEvent('group-failed');
          return { ok: false, error: friendlyError(error) };
        }
        await reload();
        return { ok: true, groupId: data };
      },

      async previewGroup(code) {
        const normalized = normalizeInviteCode(code);
        if (!normalized) return { ok: true, preview: null };
        const { data, error } = await db.rpc('group_preview', { code: normalized });
        if (error) return { ok: false, error: friendlyError(error, 'Couldn’t check that code. Try again.') };
        // group_preview returns a table: one row for a right code, none for a wrong one.
        const row = (data as { group_id: string; name: string; member_count: number }[] | null)?.[0];
        return {
          ok: true,
          preview: row ? { groupId: row.group_id, name: row.name, memberCount: Number(row.member_count) } : null,
        };
      },

      async joinGroup(code) {
        const normalized = normalizeInviteCode(code);
        if (!normalized) return { ok: false, error: WRONG_INVITE_CODE };
        const { data, error } = await db.rpc('join_group', { code: normalized });
        if (error) {
          if (isBroken(error)) recordEvent('group-failed');
          return { ok: false, error: friendlyError(error) };
        }
        if (typeof data !== 'string') return { ok: false, error: WRONG_INVITE_CODE };
        await reload();
        return { ok: true, groupId: data };
      },

      async leaveGroup(groupId) {
        const { error } = await db.from('group_members').delete().eq('group_id', groupId).eq('member_id', userId);
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async removeMember(groupId, memberId, newInviteCode) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkRemoveMember(state, userId, groupId, memberId);
        if (!check.ok) return { ok: false, error: check.error };
        const { error } = await db.rpc('remove_member', {
          target_group: groupId,
          target_member: memberId,
          new_code: newInviteCode,
        });
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async letBackIn(groupId, memberId) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkStarter(state, userId, groupId);
        if (!check.ok) return check;
        const { error } = await db.rpc('let_back_in', { target_group: groupId, target_member: memberId });
        return error ? { ok: false, error: friendlyError(error) } : { ok: true };
      },

      async getRemovedMembers(groupId) {
        if (!state) return { ok: false, error: LOAD_FAILED };
        const check = checkStarter(state, userId, groupId);
        if (!check.ok) return check;
        const { data, error } = await db.rpc('removed_members', { target_group: groupId });
        if (error) return { ok: false, error: friendlyError(error, LOAD_FAILED) };
        // The shape removed_members() returns (migration 20261218000400_remove_members.sql).
        const rows = (data ?? []) as { member_id: string; display_name: string | null; removed_at: string }[];
        return {
          ok: true,
          removed: rows.map((r) => ({ memberId: r.member_id, name: r.display_name ?? '', removedAt: r.removed_at })),
        };
      },

      async getGroupHistory(groupId) {
        const { data, error } = await db.rpc('group_history', { target_group: groupId, today: localDay() });
        if (error || !data || !state) return { ok: false, error: HISTORY_FAILED };
        return { ok: true, history: toHistory(data as HistoryRow, state) };
      },

      async getGameDays(groupId, gameId, before) {
        const { data, error } = await db.rpc('group_game_days', {
          target_group: groupId,
          target_game: gameId,
          before_day: before,
        });
        if (error || !data || !state) return { ok: false, error: HISTORY_FAILED };
        return { ok: true, posts: (data as PostRow[]).map((row) => toPost(row, state)) };
      },

      async getDayPosts(groupId, day) {
        const { data, error } = await db.rpc('group_day', { target_group: groupId, target_day: day });
        if (error || !data || !state) return { ok: false, error: HISTORY_FAILED };
        return { ok: true, posts: await toPostsWithScreenshots(data as PostRow[], state) };
      },

      async addGroupGames(groupId, gameIds) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkAddGames(state, userId, groupId, gameIds);
        if (!check.ok) return check;
        if (check.gameIds.length === 0) return { ok: true };
        const { error } = await db.rpc('add_group_games', { target_group: groupId, game_ids: check.gameIds });
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async removeGroupGames(groupId, gameIds) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkRemoveGames(state, userId, groupId);
        if (!check.ok) return check;
        const { error } = await db.from('group_games').delete().eq('group_id', groupId).in('game_id', gameIds);
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async addCustomGame(rule, groupId) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkNewGame(state, userId, groupId, rule);
        if (!check.ok) return check;
        const { data, error } = await db.rpc('add_custom_game', {
          target_group: groupId,
          game_name: check.rule.name,
          game_direction: check.rule.direction,
          match: check.rule.matchText,
          score_index: check.rule.scoreIndex,
          puzzle_index: check.rule.puzzleIndex,
          link: check.rule.url,
        });
        if (error?.code === UNIQUE_VIOLATION) return { ok: false, error: NAME_TAKEN };
        if (error || typeof data !== 'string') return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true, gameId: data };
      },

      async setGameLink(gameId, link) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkSetGameLink(state, gameId, link);
        if (!check.ok) return check;
        const { error } = await db.rpc('set_game_link', { target_game: gameId, link: check.url });
        if (error) {
          return {
            ok: false,
            error: friendlyError(error, 'Couldn’t save the link. Check your connection and try again.'),
          };
        }
        await reload();
        return { ok: true };
      },

      async addToMyGames(gameId) {
        const { error } = await db
          .from('my_games')
          .upsert({ member_id: userId, game_id: gameId }, { ignoreDuplicates: true });
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async removeFromMyGames(gameId) {
        const { error } = await db.from('my_games').delete().eq('member_id', userId).eq('game_id', gameId);
        if (error) return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true };
      },

      async addMyCustomGame(rule) {
        if (!state) return { ok: false, error: FAILED_TO_SAVE };
        const check = checkNewGame(state, userId, null, rule);
        if (!check.ok) return check;
        const { data, error } = await db.rpc('add_my_custom_game', {
          game_name: check.rule.name,
          game_direction: check.rule.direction,
          match: check.rule.matchText,
          score_index: check.rule.scoreIndex,
          puzzle_index: check.rule.puzzleIndex,
          link: check.rule.url,
        });
        if (error?.code === UNIQUE_VIOLATION) return { ok: false, error: NAME_TAKEN };
        if (error || typeof data !== 'string') return { ok: false, error: friendlyError(error) };
        await reload();
        return { ok: true, gameId: data };
      },

      async getPostingKey() {
        const found = await checkKey();
        return 'error' in found
          ? { ok: false, error: friendlyError(found.error, 'Couldn’t check your posting key. Try again.') }
          : { ok: true, postingKey: found.postingKey };
      },

      async getSuggestions() {
        const [order, hidden] = await Promise.all([
          db.rpc('my_game_suggestions'),
          db.from('hidden_suggestions').select('game_id').eq('member_id', userId),
        ]);
        if (order.error || hidden.error) {
          return {
            ok: false,
            error: friendlyError(order.error ?? hidden.error, 'Couldn’t load suggestions. Try again.'),
          };
        }
        return {
          ok: true,
          // my_game_suggestions returns a table of game ids, best first (migration 20261221000000).
          order: ((order.data as { game_id: string }[] | null) ?? []).map((r) => r.game_id),
          hidden: ((hidden.data as { game_id: string }[] | null) ?? []).map((r) => r.game_id),
        };
      },

      async hideSuggestion(gameId) {
        const { error } = await db
          .from('hidden_suggestions')
          .upsert({ member_id: userId, game_id: gameId }, { ignoreDuplicates: true });
        return error ? { ok: false, error: friendlyError(error) } : { ok: true };
      },

      async unhideSuggestion(gameId) {
        const { error } = await db.from('hidden_suggestions').delete().eq('member_id', userId).eq('game_id', gameId);
        return error ? { ok: false, error: friendlyError(error) } : { ok: true };
      },

      async setPostingKey(key) {
        const { error } = await db.rpc('set_posting_key', { key });
        if (error) return { ok: false, error: friendlyError(error, 'Couldn’t make a posting key. Try again.') };
        // No reload: nothing else changed, and the phone must keep the key before they switch to Shortcuts.
        keyMade({ last4: key.slice(-4), createdAt: new Date().toISOString(), lastUsedAt: null });
        return { ok: true };
      },
    };
  }, [state, userId, reload, checkKey, keyMade]);

  const stateWithKey = useMemo(() => state && { ...state, postingKey: knownKey }, [state, knownKey]);
  return { state: stateWithKey, loadError, actions, refresh: reload };
}
