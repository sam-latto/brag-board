import { parseShare } from '../games/parseShare';
import type { GameDefinition } from '../games/types';

/** Gives up on the clipboard after this long, in case a browser's paste prompt never answers. */
const CLIPBOARD_TIMEOUT_MS = 10_000;

export function canReadClipboard(): boolean {
  return typeof navigator.clipboard?.readText === 'function';
}

/**
 * The copied text, or '' if the browser can't read it, the person said no, or
 * the prompt didn't answer in time. Call it straight from a tap: browsers only
 * allow reading the clipboard then, and iPhone first shows its own "Paste" button.
 */
export async function readClipboardText(): Promise<string> {
  if (!canReadClipboard()) return '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((resolve) => (timer = setTimeout(() => resolve(''), CLIPBOARD_TIMEOUT_MS)));
  try {
    const text: unknown = await Promise.race([navigator.clipboard.readText(), timeout]);
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A copied game result (Share → Copy in the game), so posting is one tap even on
 * iPhone, which can't share into the app. Returns the text only if it's a result
 * Brag Board recognizes; anything else on the clipboard (a password, a message)
 * is dropped here and never shown or kept.
 */
export async function readCopiedResult(games: readonly GameDefinition[]): Promise<string> {
  const text = await readClipboardText();
  return isJustAResult(text, games) ? text : '';
}

/** Real shared results are a handful of lines. */
const MAX_RESULT_LINES = 12;
const URL_LINE = /^https?:\/\/\S+$/;
const WORD = /[A-Za-z]{3}/;

/** The game's own link to a numbered puzzle, shared without https (Karman's "karman.day/78"). */
function isOwnBareLink(line: string, game: GameDefinition | undefined): boolean {
  if (!game?.url) return false;
  const start = `${new URL(game.url).host}/`;
  return line.startsWith(start) && /^\d+$/.test(line.slice(start.length));
}

/**
 * True if the text is a result and nothing else, so text copied along with it
 * (a message above it, a note below it) is never filled in without the person
 * pasting it themselves.
 *
 * - Every game's first line is needed to read it, so if the result still reads
 *   without the first line, that line was something else.
 * - The last line of a real result is part of the game's board, a score or the
 *   game's link. If the result reads without it and it has words, it's something else.
 */
function isJustAResult(text: string, games: readonly GameDefinition[]): boolean {
  const outcome = parseShare(text, games);
  if (!outcome.ok) return false;
  const lines = outcome.text.split('\n').filter((line) => line.trim());
  if (lines.length > MAX_RESULT_LINES) return false;

  const readsAs = (part: string[]) => {
    const other = parseShare(part.join('\n'), games);
    return other.ok && other.result.gameId === outcome.result.gameId;
  };
  if (lines.length > 1 && readsAs(lines.slice(1))) return false;
  const last = lines.at(-1)!.trim();
  const game = games.find((g) => g.id === outcome.result.gameId);
  const isLink = URL_LINE.test(last) || isOwnBareLink(last, game);
  if (lines.length > 1 && readsAs(lines.slice(0, -1)) && WORD.test(last) && !isLink) return false;
  return true;
}
