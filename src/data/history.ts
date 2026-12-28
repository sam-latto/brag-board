// A group's history: what the stores return, and the rules for showing it
// (docs/design/group-history.md).
import type { GameDefinition } from '../games/types';
import { addDays } from '../lib/dates';
import type { Member, Post } from './types';

/** The "Last 30 days" range. Must match group_history() in 20261227000000_group_history.sql. */
export const RECENT_DAYS = 30;
/** Days someone needs before they get an average. */
export const MIN_AVERAGE_DAYS = 3;
/** Days someone needs to be marked best, once All time covers more than RECENT_DAYS. */
const MIN_BEST_DAYS_ALL_TIME = 15;
/** Finished scores a game needs before one is called a record. */
const MIN_RECORD_SCORES = 3;

export type HistoryRange = 'recent' | 'all';

/** How one person has finished in one game, on the finished days that count. */
export interface Finishes {
  range: HistoryRange;
  gameId: string;
  memberId: string;
  /** Days that count. Zero if they only ever played alone. */
  days: number;
  /** Average place, to one decimal. Null if no days count. */
  average: number | null;
  firsts: number;
  seconds: number;
  thirds: number;
}

export interface GameRecord {
  gameId: string;
  /** How many finished scores the group has in this game. */
  scoreCount: number;
  /** For everyone level on the best score, the post they first got it with. Whoever got it first comes first. */
  holders: Post[];
}

export interface GroupHistory {
  finishes: Finishes[];
  records: GameRecord[];
  /** The first finished day with a score, by game id. */
  firstDays: Record<string, string>;
}

/** The group's first finished day with a score, or null if there's none yet. */
export function firstDay(history: GroupHistory): string | null {
  return Object.values(history.firstDays).sort()[0] ?? null;
}

/** Whether there's more to see than the last 30 days. If not, only All time is offered. */
export function hasOlderDays(history: GroupHistory, today: string): boolean {
  const first = firstDay(history);
  return first !== null && first < addDays(today, -RECENT_DAYS);
}

/** Days someone needs to be marked best: more once the range covers more than RECENT_DAYS. */
export function minDaysForBest(history: GroupHistory, range: HistoryRange, today: string): number {
  return range === 'all' && hasOlderDays(history, today) ? MIN_BEST_DAYS_ALL_TIME : MIN_AVERAGE_DAYS;
}

export interface MemberFinishes {
  member: Member;
  /** Missing if they have no scores in the range. */
  finishes?: Finishes;
  /** Their average place, or null until enough days count. */
  average: number | null;
  /** The lowest average in the game, shared if level. */
  isBest: boolean;
}

/** One game's row of the history: every member, with how they've finished. */
export function gameFinishes(
  history: GroupHistory,
  gameId: string,
  members: Member[],
  range: HistoryRange,
  today: string,
): MemberFinishes[] {
  const rows = members.map((member) => {
    const finishes = history.finishes.find((f) => f.range === range && f.gameId === gameId && f.memberId === member.id);
    return { member, finishes, average: finishes && finishes.days >= MIN_AVERAGE_DAYS ? finishes.average : null };
  });

  const daysForBest = minDaysForBest(history, range, today);
  const contends = (row: (typeof rows)[number]) => (row.finishes?.days ?? 0) >= daysForBest;
  // Being best means beating someone, so at least two people need an average.
  const isContest = rows.filter((r) => r.average !== null).length >= 2;
  const best = Math.min(...rows.filter(contends).flatMap((r) => r.average ?? []));
  return rows.map((r) => ({ ...r, isBest: isContest && contends(r) && r.average === best }));
}

/** Best average first, then most wins. People without an average come last. */
export function byAverage(a: MemberFinishes, b: MemberFinishes): number {
  if (a.average !== b.average) return (a.average ?? Number.MAX_VALUE) - (b.average ?? Number.MAX_VALUE);
  return (b.finishes?.firsts ?? -1) - (a.finishes?.firsts ?? -1);
}

/** A game's record to show, or null if it has too few scores or perfect scores are common in it. */
export function shownRecord(history: GroupHistory, game: GameDefinition): GameRecord | null {
  const record = history.records.find((r) => r.gameId === game.id);
  if (!record || game.perfectIsCommon) return null;
  return record.scoreCount >= MIN_RECORD_SCORES ? record : null;
}
