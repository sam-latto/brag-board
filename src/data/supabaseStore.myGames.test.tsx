// The Supabase store's side of My games, against a faked client: what loads when
// my_games doesn't, and what adding a game sends.
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { myGames } from './selectors';
import { useSupabaseStore } from './supabaseStore';

type Answer = { data: unknown; error: { message: string; code?: string } | null };

const fake = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  rpc: vi.fn(),
  upsert: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  supabase: {
    from: (table: string) => {
      const answer = Promise.resolve(fake.tables[table]);
      const query = {
        select: () => query,
        eq: () => query,
        gte: () => query,
        delete: () => {
          const where: Record<string, unknown> = {};
          const removal = {
            eq: (column: string, value: unknown) => {
              where[column] = value;
              return removal;
            },
            then: (done: (answer: unknown) => void) => void Promise.resolve(fake.remove(table, where)).then(done),
          };
          return removal;
        },
        upsert: (...args: unknown[]) => fake.upsert(table, ...args),
        then: answer.then.bind(answer),
      };
      return query;
    },
    rpc: fake.rpc,
  },
}));

const ok = (data: unknown): Answer => ({ data, error: null });
const failed = (message: string, code?: string): Answer => ({ data: null, error: { message, code } });
const RULE = {
  name: 'Tile Trail',
  direction: 'higher',
  matchText: 'Tile Trail #',
  scoreIndex: 1,
  puzzleIndex: 0,
} as const;

/** Answers every database function the same way, except the one each load calls. */
const answerRpc = (answer: Answer) =>
  fake.rpc.mockImplementation((name: string) =>
    Promise.resolve(name === 'my_added_games' ? ok([{ game_id: 'tile' }]) : answer),
  );

beforeEach(() => {
  vi.clearAllMocks();
  answerRpc(ok('new-id'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  fake.tables = {
    profiles: ok([{ id: 'me', display_name: 'Me' }]),
    groups: ok([]),
    games: ok([]),
    posts: ok([
      {
        id: 'p1',
        member_id: 'me',
        game_id: 'krillion',
        puzzle_id: '155',
        day: '2026-12-23',
        value: 295,
        failed: false,
        text: 'Krillion #155 🦐\n295',
        screenshot_path: null,
        posted_at: '2026-12-23T12:00:00Z',
      },
    ]),
    my_games: ok([{ game_id: 'contexto' }]),
  };
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function openStore() {
  const hook = renderHook(() => useSupabaseStore('me'));
  await waitFor(() => expect(hook.result.current.state).not.toBeNull());
  return hook;
}
type Hook = Awaited<ReturnType<typeof openStore>>;
const shown = (hook: Hook) => myGames(hook.result.current.state!).map((g) => g.id);

async function run<T>(action: () => Promise<T>): Promise<T> {
  let result!: T;
  await act(async () => {
    result = await action();
  });
  return result;
}

describe('loading', () => {
  it('shows saved games, not ones removed since posting', async () => {
    expect(shown(await openStore())).toEqual(['contexto']);
  });

  it('keeps my saved games when a later load of them fails', async () => {
    const hook = await openStore();
    fake.tables.my_games = failed('timeout');
    expect(await run(() => hook.result.current.refresh())).toBe(false);
    expect(shown(hook)).toContain('contexto');
  });
});

describe('removing', () => {
  it('deletes only my own row for that game', async () => {
    const hook = await openStore();
    fake.remove.mockReturnValue(ok(null));
    fake.tables.my_games = ok([]);
    expect(await run(() => hook.result.current.actions.removeFromMyGames('contexto'))).toEqual({ ok: true });
    expect(fake.remove).toHaveBeenCalledWith('my_games', { member_id: 'me', game_id: 'contexto' });
    expect(shown(hook)).toEqual([]);
  });

  it('keeps the game and says so when it fails', async () => {
    const hook = await openStore();
    fake.remove.mockReturnValue(failed('permission denied for table my_games', '42501'));
    const removed = await run(() => hook.result.current.actions.removeFromMyGames('contexto'));
    expect(removed).toEqual({ ok: false, error: expect.stringMatching(/^Couldn’t save/) as string });
    expect(shown(hook)).toEqual(['contexto']);
  });
});

describe('adding', () => {
  it('saves a library game under my own id, ignoring one that’s there', async () => {
    const hook = await openStore();
    fake.upsert.mockResolvedValue(ok(null));
    fake.tables.my_games = ok([{ game_id: 'contexto' }, { game_id: 'wordle' }]);
    expect(await run(() => hook.result.current.actions.addToMyGames('wordle'))).toEqual({ ok: true });
    expect(fake.upsert).toHaveBeenCalledWith(
      'my_games',
      { member_id: 'me', game_id: 'wordle' },
      { ignoreDuplicates: true },
    );
    expect(shown(hook)).toContain('wordle');
  });

  it('hides the database’s own error messages', async () => {
    const hook = await openStore();
    fake.upsert.mockResolvedValue(failed('new row violates row-level security policy for table "my_games"'));
    const saved = await run(() => hook.result.current.actions.addToMyGames('wordle'));
    expect(saved).toEqual({ ok: false, error: expect.stringMatching(/^Couldn’t save/) as string });
  });

  it('adds a new game through add_my_custom_game', async () => {
    const hook = await openStore();
    expect(await run(() => hook.result.current.actions.addMyCustomGame(RULE))).toEqual({ ok: true, gameId: 'new-id' });
    expect(fake.rpc).toHaveBeenCalledWith('add_my_custom_game', {
      game_name: 'Tile Trail',
      game_direction: 'higher',
      match: 'Tile Trail #',
      score_index: 1,
      puzzle_index: 0,
      link: null,
    });
  });

  it('passes on the daily limit, and says when a name was just taken', async () => {
    const hook = await openStore();
    const add = () => run(() => hook.result.current.actions.addMyCustomGame(RULE));
    const limit = 'You can add up to 10 new games a day. Try again tomorrow.';
    answerRpc(failed(limit, 'P0001'));
    expect(await add()).toEqual({ ok: false, error: limit });
    answerRpc(failed('duplicate key value', '23505'));
    expect(await add()).toEqual({ ok: false, error: expect.stringMatching(/already a game called that/) as string });
  });

  it('refuses a taken name without asking the server', async () => {
    const hook = await openStore();
    const saved = await run(() => hook.result.current.actions.addMyCustomGame({ ...RULE, name: ' WORDLE ' }));
    expect(saved.ok).toBe(false);
    expect(fake.rpc).not.toHaveBeenCalledWith('add_my_custom_game', expect.anything());
  });
});

describe('links on games I added', () => {
  const setLink = (hook: Hook, game: string, link: string | null) =>
    run(() => hook.result.current.actions.setGameLink(game, link));

  it('sends the tidied address, or null to remove it', async () => {
    const hook = await openStore();
    expect(hook.result.current.state!.addedGameIds).toEqual(['tile']);
    expect(await setLink(hook, 'tile', 'Tile.example')).toEqual({ ok: true });
    expect(fake.rpc).toHaveBeenCalledWith('set_game_link', { target_game: 'tile', link: 'https://tile.example/' });
    await setLink(hook, 'tile', null);
    expect(fake.rpc).toHaveBeenCalledWith('set_game_link', { target_game: 'tile', link: null });
  });

  it('refuses bad addresses and other people’s games without asking the server', async () => {
    const hook = await openStore();
    expect((await setLink(hook, 'tile', 'javascript:alert(1)')).ok).toBe(false);
    expect((await setLink(hook, 'wordle', 'https://tile.example')).ok).toBe(false);
    expect(fake.rpc).not.toHaveBeenCalledWith('set_game_link', expect.anything());
  });

  it('sends the link of a new game in a group’s flow too, and drops a hostile one', async () => {
    const hook = await openStore();
    const add = (url: string) => run(() => hook.result.current.actions.addCustomGame({ ...RULE, url }, null));
    expect((await add('javascript:alert(1)')).ok).toBe(false);
    expect(fake.rpc).not.toHaveBeenCalledWith('add_custom_game', expect.anything());
    await add('Tile.example/play');
    expect(fake.rpc).toHaveBeenCalledWith(
      'add_custom_game',
      expect.objectContaining({ target_group: null, link: 'https://tile.example/play' }),
    );
  });

  it('gives no link to a game loaded with one the app wouldn’t accept', async () => {
    const row = { direction: 'higher', score_index: 1, puzzle_index: 0, created_at: '2026-12-24T00:00:00Z' };
    fake.tables.games = ok([
      { ...row, id: 'good', name: 'Good', match_text: 'Good #', url: 'https://good.example/' },
      { ...row, id: 'bad', name: 'Bad', match_text: 'Bad #', url: 'javascript:alert(1)' },
      { ...row, id: 'login', name: 'Login', match_text: 'Login #', url: 'https://good.example@evil.example/' },
    ]);
    fake.tables.my_games = ok([{ game_id: 'good' }, { game_id: 'bad' }, { game_id: 'login' }]);
    const hook = await openStore();
    const links = Object.fromEntries(myGames(hook.result.current.state!).map((g) => [g.id, g.url]));
    expect(links).toEqual({ good: 'https://good.example/', bad: undefined, login: undefined });
  });

  it('passes on the daily limit, and hides the database’s own errors', async () => {
    const hook = await openStore();
    const limit = 'You’ve changed links a lot today. Try again tomorrow.';
    answerRpc(failed(limit, 'P0001'));
    expect(await setLink(hook, 'tile', 'https://tile.example')).toEqual({ ok: false, error: limit });
    answerRpc(failed('violates check constraint "games_url_check"', '23514'));
    expect(await setLink(hook, 'tile', 'https://tile.example')).toEqual({
      ok: false,
      error: expect.stringMatching(/^Couldn’t save the link/) as string,
    });
  });
});
