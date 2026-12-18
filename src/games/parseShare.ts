import { BUILTIN_GAMES } from './builtins';
import { normalizeShareText } from './text';
import type { GameDefinition, ParsedResult } from './types';

/** Longest shared result we accept. Real ones are a few hundred characters. */
export const MAX_SHARE_LENGTH = 2000;

export type ParseOutcome =
  { ok: true; result: ParsedResult; text: string } | { ok: false; reason: 'empty' | 'too-long' | 'unrecognized' };

/**
 * Works out which game a shared result is from and reads its score.
 * `games` defaults to the built-in games; pass a group's games to include custom ones.
 */
export function parseShare(
  rawText: string,
  games: readonly GameDefinition[] = BUILTIN_GAMES,
  today: Date = new Date(),
): ParseOutcome {
  if (rawText.length > MAX_SHARE_LENGTH) return { ok: false, reason: 'too-long' };
  const text = normalizeShareText(rawText);
  if (!text) return { ok: false, reason: 'empty' };
  for (const game of games) {
    const result = game.parse(text, today);
    if (result) return { ok: true, result, text };
  }
  return { ok: false, reason: 'unrecognized' };
}
