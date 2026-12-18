import type { Direction } from '../games/types';

export interface RankInput {
  memberId: string;
  /** Null when the member failed or gave up. */
  value: number | null;
  failed: boolean;
}

export interface Placement {
  /** 1 for first. Tied members share a place, and the next place skips (1, 2, 2, 4). */
  place: number;
  tied: boolean;
  failed: boolean;
}

/**
 * Ranks one game's results for one day within a group. Members who failed rank
 * below everyone who finished, tied with each other. Members with no result
 * get no placement.
 */
export function rankResults(results: readonly RankInput[], direction: Direction): Map<string, Placement> {
  const finished = results.filter((r): r is RankInput & { value: number } => !r.failed && r.value !== null);
  const failed = results.filter((r) => r.failed || r.value === null);
  const better = direction === 'higher' ? (a: number, b: number) => b - a : (a: number, b: number) => a - b;
  const sorted = [...finished].sort((a, b) => better(a.value, b.value));

  const countOf = new Map<number, number>();
  for (const r of sorted) countOf.set(r.value, (countOf.get(r.value) ?? 0) + 1);

  const placements = new Map<string, Placement>();
  for (const r of sorted) {
    placements.set(r.memberId, {
      place: sorted.findIndex((other) => other.value === r.value) + 1,
      tied: (countOf.get(r.value) ?? 0) > 1,
      failed: false,
    });
  }

  const failedPlace = sorted.length + 1;
  for (const r of failed) {
    placements.set(r.memberId, { place: failedPlace, tied: failed.length > 1, failed: true });
  }
  return placements;
}

/** "1st", "2nd", "T3rd" (tied), "11th". */
export function formatPlace({ place, tied }: Placement): string {
  const lastTwo = place % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th');
  return `${tied ? 'T' : ''}${place}${suffix}`;
}
