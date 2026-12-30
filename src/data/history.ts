// A group's history: what the stores return, and the rules for showing it
// (docs/design/group-history.md).
import type { GameDefinition } from '../games/types';
import { roundAverage } from '../games/averageScore';
import { addDays } from '../lib/dates';
import type { Member, Post } from './types';

/** The "Last 30 days" range. Must match group_history() in 20261229000000_average_scores.sql. */
export const RECENT_DAYS = 30;
/** Days someone needs before they get an average. */
export const MIN_AVERAGE_DAYS = 3;
/** Days someone needs to be marked best, once All time covers more than RECENT_DAYS. */
const MIN_BEST_DAYS_ALL_TIME = 15;
/** Finished scores a game needs before one is called a record. */
const MIN_RECORD_SCORES = 3;

export type HistoryRange = 'recent' | 'all';
/** Which average the history shows. */
export type AverageKind = 'place' | 'score';

/** How one person has finished in one game, on the finished days that count. */
export interface Finishes {
  range: HistoryRange;
  gameId: string;
  memberId: string;
  /** Days that count. Zero if they only ever played alone. */
  days: number;
  /** Average place, to one decimal. Null if no days count. */
  average: number | null;
  /** Days with a finished score, whether or not anyone else played. */
  scoreDays: number;
  /** Average of those scores, to one decimal. Null if there are none. */
  averageScore: number | null;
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
  /** Their average place or score, or null until enough days count. */
  average: number | null;
  /** The best average in the game, shared if level. */
  isBest: boolean;
}

/** One kind of average, and how many days it's from. */
function averageOf(finishes: Finishes | undefined, game: GameDefinition, kind: AverageKind) {
  if (!finishes) return { days: 0, average: null };
  if (kind === 'place') return { days: finishes.days, average: finishes.average };
  // Rounded as it's shown, so people whose averages look the same are level.
  const { scoreDays, averageScore } = finishes;
  return { days: scoreDays, average: averageScore === null ? null : roundAverage(averageScore, game) };
}

/** Sorts averages best first: the lowest place, or the lowest or highest score. */
function betterAverage(game: GameDefinition, kind: AverageKind) {
  const highestWins = kind === 'score' && game.direction === 'higher';
  return (a: number, b: number) => (highestWins ? b - a : a - b);
}

/** One game's row of the history: every member, with how they've finished. */
export function gameFinishes(
  history: GroupHistory,
  game: GameDefinition,
  members: Member[],
  range: HistoryRange,
  kind: AverageKind,
  today: string,
): MemberFinishes[] {
  const rows = members.map((member) => {
    const finishes = history.finishes.find(
      (f) => f.range === range && f.gameId === game.id && f.memberId === member.id,
    );
    const { days, average } = averageOf(finishes, game, kind);
    return { member, finishes, days, average: days >= MIN_AVERAGE_DAYS ? average : null };
  });

  const daysForBest = minDaysForBest(history, range, today);
  // Being best means beating someone, so at least two people need an average.
  const isContest = rows.filter((r) => r.average !== null).length >= 2;
  const [best] = rows
    .filter((r) => r.days >= daysForBest)
    .flatMap((r) => r.average ?? [])
    .sort(betterAverage(game, kind));
  return rows.map(({ days, ...r }) => ({ ...r, isBest: isContest && days >= daysForBest && r.average === best }));
}

/** Best average first, then most wins. People without an average come last. */
export function byAverage(game: GameDefinition, kind: AverageKind) {
  const better = betterAverage(game, kind);
  return (a: MemberFinishes, b: MemberFinishes): number => {
    if (a.average !== b.average) {
      if (a.average === null) return 1;
      if (b.average === null) return -1;
      return better(a.average, b.average);
    }
    return (b.finishes?.firsts ?? -1) - (a.finishes?.firsts ?? -1);
  };
}

/**
 * The game, with its averages written as times if its scores are. A game someone added
 * doesn't say so, but its record does: anyone with an average score means there is one.
 */
export function withAverageStyle(game: GameDefinition, history: GroupHistory): GameDefinition {
  const record = history.records.find((r) => r.gameId === game.id);
  const isTime = /^\d+(:\d{2})+$/.test(record?.holders[0]?.result.display.main ?? '');
  return isTime ? { ...game, averageStyle: 'time' } : game;
}

/** A game's record to show, or null if it has too few scores or perfect scores are common in it. */
export function shownRecord(history: GroupHistory, game: GameDefinition): GameRecord | null {
  const record = history.records.find((r) => r.gameId === game.id);
  if (!record || game.perfectIsCommon) return null;
  return record.scoreCount >= MIN_RECORD_SCORES ? record : null;
}
