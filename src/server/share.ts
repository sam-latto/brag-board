// What /api/share replies to the iPhone Shortcut "Add to Brag Board".
// The Shortcut shows the reply as a notification, so every outcome is one or two
// plain sentences. See docs/design/iphone-shortcut.md (section 4).
//
// The shared text is untrusted: it's read with the app's own score readers and
// never echoed back. The database checks the score again when it's posted.
import { BUILTIN_GAMES } from '../games/builtins';
import { MAX_SHARE_LENGTH, parseShare } from '../games/parseShare';
import type { ParsedResult } from '../games/types';
import { addDays, fromDay, relativeDayName } from '../lib/dates';
import { SHORTCUT_TEST_MESSAGE } from '../lib/shortcutTestMessage';

/** Calls a Supabase database function as a signed-out caller. */
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: string | null }>;

export const REPLIES = {
  badKey: 'This Shortcut’s key doesn’t work any more. In Brag Board, go to Profile → Post from the Share menu.',
  nothing: 'Nothing to post. Share a game result, or copy one first.',
  tooLong: 'That’s too long to be a game result.',
  unrecognized: 'Brag Board doesn’t recognize that game. Share the result from the game’s Share or Copy button.',
  tooMany: 'Too many tries. Wait a minute and try again.',
  serverError: 'Brag Board couldn’t post that right now. Try again in a minute, or post it in the app.',
} as const;

interface ShareBody {
  text: string;
  key: string;
  /** The phone's own date (YYYY-MM-DD), so "today" is the person's today. */
  today: string;
}

/** Reads the Shortcut's JSON body: { text, key, date? }. Anything missing becomes ''. */
export function readShareBody(body: unknown, now: Date = new Date()): ShareBody {
  const field = (name: string) => {
    const value = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[name] : undefined;
    return typeof value === 'string' ? value : '';
  };
  return { text: field('text'), key: field('key').trim(), today: phoneDay(field('date'), now) };
}

/**
 * The phone's date, if it's sensible (within a day of the server's), else the server's.
 * Shortcuts sends ISO 8601 like 2026-12-18T21:04:00-05:00: the date part is the local day.
 */
function phoneDay(sent: string, now: Date): string {
  const serverDay = now.toISOString().slice(0, 10);
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(sent)?.[1];
  if (!day || Number.isNaN(fromDay(day).getTime())) return serverDay;
  return [addDays(serverDay, -1), serverDay, addDays(serverDay, 1)].includes(day) ? day : serverDay;
}

/** The longest a reply waits for a failure to be counted. */
const COUNT_WAIT_MS = 1000;

/**
 * Counts a failure for the owner's dashboard, without whose it was. The reply never depends
 * on it, but waits a moment for it, because Vercel may stop the function once it has replied.
 */
async function countFailure(rpc: Rpc, key: string, event: 'unreadable' | 'post-failed', game: string | null) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeUp = new Promise<void>((resolve) => (timer = setTimeout(resolve, COUNT_WAIT_MS)));
  const counted = rpc('record_shortcut_failure', { key, event, game }).then(
    () => undefined,
    () => undefined,
  );
  await Promise.race([counted, timeUp]);
  clearTimeout(timer);
}

export async function replyToShare(body: unknown, rpc: Rpc, now: Date = new Date()): Promise<string> {
  const { text, key, today } = readShareBody(body, now);
  if (!key) return REPLIES.badKey;

  if (text.trim() === SHORTCUT_TEST_MESSAGE) {
    const { data, error } = await rpc('check_posting_key', { key });
    if (error) return errorReply(error);
    return typeof data === 'string' ? `Connected as ${data} ✓ Nothing was posted.` : REPLIES.badKey;
  }

  const outcome = parseShare(text, BUILTIN_GAMES, fromDay(today));
  if (!outcome.ok) {
    if (outcome.reason === 'empty') return REPLIES.nothing;
    await countFailure(rpc, key, 'unreadable', null);
    return outcome.reason === 'too-long' ? REPLIES.tooLong : REPLIES.unrecognized;
  }
  const { result } = outcome;
  const game = BUILTIN_GAMES.find((g) => g.id === result.gameId);
  if (!game) return REPLIES.unrecognized;

  // Same rule as the app (src/data/posting.ts): dated puzzles go on their own day.
  const day = game.puzzleDate?.(result.puzzleId) ?? today;
  if (day !== today && day !== addDays(today, -1)) {
    return `That’s an older ${game.name}. Only today’s and yesterday’s puzzles can be posted.`;
  }

  const { data, error } = await rpc('post_with_key', {
    key,
    game_id: result.gameId,
    puzzle_id: result.puzzleId,
    day,
    value: result.value,
    failed: result.failed,
    text: outcome.text.slice(0, MAX_SHARE_LENGTH),
  });
  if (error) {
    // An impossible score counts too: our own reader accepted it, so something disagrees.
    const isExpected = /Too many tries|Only today/.test(error);
    if (!isExpected) await countFailure(rpc, key, 'post-failed', game.id);
    return errorReply(error, game.name);
  }

  const score = `${game.name} ${scoreText(result)}`;
  switch (data) {
    case 'posted':
      return `Posted ${score} ✓`;
    case 'posted-no-group':
      return `Posted ${score} ✓ None of your groups plays ${game.name} yet, so it’s not on a board.`;
    case 'duplicate':
      return `You already posted ${game.name} ${relativeDayName(day, today).toLowerCase()}. One score per game per day.`;
    case 'bad-key':
      return REPLIES.badKey;
    default:
      return REPLIES.serverError;
  }
}

function scoreText(result: ParsedResult): string {
  return `${result.display.main}${result.display.suffix ?? ''}`;
}

/** Turns a database error into a reply. Only known messages are passed on. */
function errorReply(message: string, gameName?: string): string {
  if (/Too many tries/.test(message)) return REPLIES.tooMany;
  if (gameName && /possible score|possible puzzle|can be failed/.test(message)) {
    return `That doesn’t look like a real ${gameName} score, so it wasn’t posted.`;
  }
  if (gameName && /Only today/.test(message)) {
    return `That’s an older ${gameName}. Only today’s and yesterday’s puzzles can be posted.`;
  }
  return REPLIES.serverError;
}
