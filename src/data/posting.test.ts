import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from '../games/builtins';
import { customGame } from '../games/customGame';
import { parseShare } from '../games/parseShare';
import type { GameDefinition } from '../games/types';
import { checkNewPost } from './posting';
import type { AppState, Post } from './types';

const TODAY = '2026-12-17';
const game = (id: string) => BUILTIN_GAMES.find((g) => g.id === id) as GameDefinition;

function parsed(text: string) {
  const outcome = parseShare(text, undefined, new Date(2026, 11, 17));
  if (!outcome.ok) throw new Error(`did not parse: ${text}`);
  return outcome.result;
}

function post(memberId: string, text: string, day: string): Post {
  return { id: `${memberId}-${day}`, memberId, day, postedAt: `${day}T12:00:00Z`, text, result: parsed(text) };
}

function state(posts: Post[] = []): AppState {
  return { currentMemberId: 'me', members: [], groups: [], customGames: [], addedGameIds: [], myGameIds: [], posts };
}

const mini = (date: string, time = '0:40') => `I solved the ${date} New York Times Mini Crossword in ${time}!`;

describe('checkNewPost', () => {
  it("files a dated puzzle under its own day: yesterday's Mini goes on yesterday", () => {
    const result = parsed(mini('12/16/2026'));
    expect(checkNewPost(state(), 'me', game('nyt-mini'), result, TODAY)).toEqual({ ok: true, day: '2026-12-16' });
  });

  it('works out the day of a Wordle from its number', () => {
    expect(checkNewPost(state(), 'me', game('wordle'), parsed('Wordle 2,007 3/6'), TODAY)).toEqual({
      ok: true,
      day: TODAY,
    });
    expect(checkNewPost(state(), 'me', game('wordle'), parsed('Wordle 2,006 3/6'), TODAY)).toEqual({
      ok: true,
      day: '2026-12-16',
    });
  });

  it('refuses puzzles older than yesterday', () => {
    const check = checkNewPost(state(), 'me', game('nyt-mini'), parsed(mini('1/1/2020', '0:10')), TODAY);
    expect(check).toEqual({ ok: false, error: expect.stringContaining('Only today’s and yesterday’s puzzles') });
    expect(checkNewPost(state(), 'me', game('wordle'), parsed('Wordle 1,500 2/6'), TODAY).ok).toBe(false);
  });

  it('refuses puzzles from the future', () => {
    expect(
      checkNewPost(
        state(),
        'me',
        game('contexto'),
        parsed('I played contexto.me 12/18/2026 and got it in 5 guesses.'),
        TODAY,
      ).ok,
    ).toBe(false);
  });

  it('files games without a puzzle date under the day they are posted', () => {
    expect(checkNewPost(state(), 'me', game('krillion'), parsed('Krillion #155 🦐\n295'), TODAY)).toEqual({
      ok: true,
      day: TODAY,
    });
  });

  it('refuses the same puzzle twice', () => {
    const s = state([post('me', 'Wordle 2,007 3/6', TODAY)]);
    expect(checkNewPost(s, 'me', game('wordle'), parsed('Wordle 2,007 2/6'), TODAY)).toEqual({
      ok: false,
      error: 'You already posted Wordle for today.',
    });
  });

  it('refuses a second result for the same game on the same day', () => {
    const s = state([post('me', 'Krillion #155 🦐\n295', TODAY)]);
    expect(checkNewPost(s, 'me', game('krillion'), parsed('Krillion #154 🦐\n400'), TODAY).ok).toBe(false);
  });

  it("allows yesterday's puzzle when only today's is posted", () => {
    const s = state([post('me', mini('12/17/2026'), TODAY)]);
    expect(checkNewPost(s, 'me', game('nyt-mini'), parsed(mini('12/16/2026')), TODAY)).toEqual({
      ok: true,
      day: '2026-12-16',
    });
  });

  it("is not blocked by other people's posts", () => {
    const s = state([post('someone', 'Wordle 2,007 3/6', TODAY)]);
    expect(checkNewPost(s, 'me', game('wordle'), parsed('Wordle 2,007 3/6'), TODAY).ok).toBe(true);
  });

  it('files custom games without a puzzle number under the posting day', () => {
    const custom = customGame({
      id: 'c',
      name: 'Q',
      direction: 'higher',
      matchText: 'Q ',
      scoreIndex: 0,
      puzzleIndex: null,
    });
    const result = custom.parse('Q 42', new Date(2026, 11, 17));
    if (!result) throw new Error('did not parse');
    expect(checkNewPost(state(), 'me', custom, result, TODAY)).toEqual({ ok: true, day: TODAY });
  });
});
