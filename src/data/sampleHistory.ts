// Works out a group's history from posts, for the sample store. The Supabase store
// gets the same answers from group_history(), group_game_days() and group_day()
// (20261227000000_group_history.sql and 20261229000000_average_scores.sql); a test there checks the two agree.
import type { GameDefinition } from '../games/types';
import { addDays } from '../lib/dates';
import { groupBy } from '../lib/groupBy';
import { rankResults } from '../ranking/rank';
import { RECENT_DAYS, type Finishes, type GameRecord, type GroupHistory, type HistoryRange } from './history';
import type { Group, Post } from './types';
import { HISTORY_DAYS } from './validation';

/** How many days with scores each load of a game's history brings. */
const DAYS_PER_LOAD = 14;

/**
 * The posts that count in a group: its members' posts in its games, from 14 days
 * before they joined. (The server also starts 14 days before a game was added;
 * sample groups don't keep that date.)
 */
export function groupPosts(posts: Post[], group: Group): Post[] {
  return posts.filter((p) => {
    if (!group.memberIds.includes(p.memberId) || !group.gameIds.includes(p.result.gameId)) return false;
    const joinedAt = group.joinedAt?.[p.memberId];
    return joinedAt === undefined || p.day >= addDays(joinedAt.slice(0, 10), -HISTORY_DAYS);
  });
}

/** One game's posts on the latest days before this one that anyone played. */
export function gameDays(posts: Post[], group: Group, gameId: string, before: string): Post[] {
  const earlier = groupPosts(posts, group).filter((p) => p.result.gameId === gameId && p.day < before);
  const days = [...new Set(earlier.map((p) => p.day))].sort().reverse().slice(0, DAYS_PER_LOAD);
  return earlier.filter((p) => days.includes(p.day));
}

export function groupHistory(
  posts: Post[],
  group: Group,
  games: readonly GameDefinition[],
  today: string,
): GroupHistory {
  const history: GroupHistory = { finishes: [], records: [], firstDays: {} };
  const counted = groupPosts(posts, group);
  for (const game of games) {
    const gamePosts = counted.filter((p) => p.result.gameId === game.id);
    const finishedDays = gamePosts.filter((p) => p.day < today);
    const recentDays = finishedDays.filter((p) => p.day >= addDays(today, -RECENT_DAYS));
    history.finishes.push(...finishesIn('recent', recentDays, game), ...finishesIn('all', finishedDays, game));

    const record = recordIn(gamePosts, game);
    if (record) history.records.push(record);

    const first = finishedDays.map((p) => p.day).sort()[0];
    if (first) history.firstDays[game.id] = first;
  }
  return history;
}

/** Everyone's finishes in one game, over these posts. */
function finishesIn(range: HistoryRange, posts: Post[], game: GameDefinition): Finishes[] {
  // Each person's places on the days that count. A fail has a place, but isn't a 1st, 2nd or 3rd.
  const places = new Map<string, { place: number; failed: boolean }[]>(posts.map((p) => [p.memberId, []]));
  for (const dayPosts of groupBy(posts, (p) => p.day).values()) {
    if (dayPosts.length < 2 || dayPosts.every((p) => p.result.failed)) continue;
    const results = dayPosts.map((p) => ({ memberId: p.memberId, value: p.result.value, failed: p.result.failed }));
    for (const [memberId, placement] of rankResults(results, game.direction)) places.get(memberId)?.push(placement);
  }
  const toOneDecimal = (total: number, count: number) => (count ? Math.round((total * 10) / count) / 10 : null);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  return [...places].map(([memberId, all]) => {
    const count = (place: number) => all.filter((p) => !p.failed && p.place === place).length;
    const scores = posts.filter((p) => p.memberId === memberId).flatMap((p) => p.result.value ?? []);
    return {
      range,
      gameId: game.id,
      memberId,
      days: all.length,
      average: toOneDecimal(sum(all.map((p) => p.place)), all.length),
      scoreDays: scores.length,
      averageScore: toOneDecimal(sum(scores), scores.length),
      firsts: count(1),
      seconds: count(2),
      thirds: count(3),
    };
  });
}

/** One game's best score over these posts and who holds it, or null if nobody has finished it. */
function recordIn(posts: Post[], game: GameDefinition): GameRecord | null {
  const values = posts.flatMap((p) => p.result.value ?? []);
  if (values.length === 0) return null;
  const best = game.direction === 'higher' ? Math.max(...values) : Math.min(...values);
  const bestPosts = posts
    .filter((p) => p.result.value === best)
    .sort((a, b) => a.day.localeCompare(b.day) || a.postedAt.localeCompare(b.postedAt));
  const holders = [...groupBy(bestPosts, (p) => p.memberId).values()].flatMap(([first]) => first ?? []);
  return { gameId: game.id, scoreCount: values.length, holders };
}
