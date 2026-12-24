import { parseShare } from '../games/parseShare';
import type { GameDefinition, ParsedResult } from '../games/types';
import { addDays, relativeDayName, shortDate } from '../lib/dates';
import type { AppState } from './types';

export type PostCheck = { ok: true; day: string } | { ok: false; error: string };

/**
 * Decides whether a member may post a result, and which day it belongs to.
 *
 * - A puzzle with a known date (Wordle, the Mini, Contexto, Closest2thePin)
 *   goes on that day, and must be today's or yesterday's.
 * - Other games go on the day they're posted.
 * - One post per member, game and day, and never the same puzzle twice.
 *
 * The server must enforce the same rules once there is one.
 */
export function checkNewPost(
  state: AppState,
  memberId: string,
  game: GameDefinition,
  result: ParsedResult,
  today: string,
): PostCheck {
  const day = game.puzzleDate?.(result.puzzleId) ?? today;
  if (day !== today && day !== addDays(today, -1)) {
    return {
      ok: false,
      error: `That’s the ${game.name} for ${shortDate(day)}. Only today’s and yesterday’s puzzles can be posted.`,
    };
  }
  const duplicate = state.posts.some(
    (p) =>
      p.memberId === memberId &&
      p.result.gameId === game.id &&
      (p.result.puzzleId === result.puzzleId || p.day === day),
  );
  if (duplicate) {
    return { ok: false, error: `You already posted ${game.name} for ${relativeDayName(day, today).toLowerCase()}.` };
  }
  return { ok: true, day };
}

/** A result that can be posted with one tap. */
export interface PostOffer {
  game: GameDefinition;
  text: string;
  result: ParsedResult;
  /** "today" or "yesterday". */
  dayName: string;
}

/** The result pasted to add a game, if it could also be posted now. */
export function offerToPost(state: AppState, game: GameDefinition, sample: string, today: string): PostOffer | null {
  const outcome = parseShare(sample, [game]);
  if (!outcome.ok) return null;
  const check = checkNewPost(state, state.currentMemberId, game, outcome.result, today);
  if (!check.ok) return null;
  const dayName = relativeDayName(check.day, today).toLowerCase();
  return { game, text: outcome.text, result: outcome.result, dayName };
}
