// @vitest-environment node
// Suggested games (migration 20261221000000): my_game_suggestions() ranking and
// what it may reveal, and Row Level Security on hidden_suggestions and suggested_games.
import { beforeEach, describe, expect, it } from 'vitest';
import { SUGGESTIONS } from '../../src/games/suggestions';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let me: string;
let friend: string; // in my own group
let other: string; // another person, for RLS checks

/** The shipped list's own order. The migrations must build the same one. */
const LIST = SUGGESTIONS.map((s) => s.gameId);

async function person(name: string) {
  const id = await t.createUser();
  await t.admin('insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

let groupCount = 0;
/** A group made directly (as the owner), with these members and games. */
async function group(memberIds: string[], gameIds: string[]) {
  groupCount += 1;
  const [row] = await t.admin<{ id: string }>('insert into groups (name, invite_code) values ($1, $2) returning id', [
    `Group ${groupCount}`,
    crypto.randomUUID(),
  ]);
  for (const m of memberIds)
    await t.admin('insert into group_members (group_id, member_id) values ($1, $2)', [row!.id, m]);
  for (const [i, g] of gameIds.entries())
    await t.admin('insert into group_games (group_id, game_id, position) values ($1, $2, $3)', [row!.id, g, i]);
  return row!.id;
}

/** A post made directly (the day and score checks are off for setup), `daysAgo` days back. */
async function post(member: string, gameId: string, daysAgo = 0) {
  await t.admin(
    `insert into posts (member_id, game_id, puzzle_id, day, value, text, posted_at)
     values ($1, $2, $3, current_date - $4::int, 1, 'x', now() - make_interval(days => $4::int))`,
    [member, gameId, crypto.randomUUID().slice(0, 8), daysAgo],
  );
}

/** Another group of two people who both posted recently, playing these games. */
async function activeGroup(gameIds: string[]) {
  const a = await person('A');
  const b = await person('B');
  await post(a, gameIds[0]!);
  await post(b, gameIds[0]!, 3);
  return group([a, b], gameIds);
}

const suggestions = async (user: string | null = me) =>
  (await t.as<{ game_id: string }>(user, 'select * from my_game_suggestions()')).map((r) => r.game_id);

const without = (...ids: string[]) => LIST.filter((id) => !ids.includes(id));

beforeEach(async () => {
  t = await createTestDb();
  await t.admin('alter table posts disable trigger posts_check_day');
  await t.admin('alter table posts disable trigger posts_check_score');
  me = await person('Me');
  friend = await person('Friend');
  other = await person('Other');
  // I play Wordle with a friend; I posted it today.
  await group([me, friend], ['wordle']);
  await post(me, 'wordle');
  await post(friend, 'wordle');
}, 30_000);

describe('my_game_suggestions', () => {
  it('returns only game ids: no counts, groups or members', async () => {
    await activeGroup(['wordle', 'krillion']);
    const rows = await t.as(me, 'select * from my_game_suggestions()');
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(Object.keys(row)).toEqual(['game_id']);
    const [sig] = await t.admin<{ result: string }>(
      `select pg_get_function_result('public.my_game_suggestions'::regproc) as result`,
    );
    expect(sig!.result).toBe('TABLE(game_id text)');
  });

  it('with no other groups, keeps the list’s order, leaving out games I posted', async () => {
    expect(await suggestions()).toEqual(without('wordle'));
  });

  it('two similar groups playing a game don’t change the order; three do', async () => {
    await activeGroup(['wordle', 'krillion']);
    await activeGroup(['wordle', 'krillion']);
    expect(await suggestions()).toEqual(without('wordle'));
    await activeGroup(['wordle', 'krillion']);
    expect((await suggestions())[0]).toBe('krillion');
    expect(await suggestions()).toEqual(['krillion', ...without('wordle', 'krillion')]);
  });

  it('ranks by how many similar groups play a game, ties in the list’s order', async () => {
    for (let i = 0; i < 4; i++) await activeGroup(['wordle', 'nyt-mini', 'krillion']);
    for (let i = 0; i < 3; i++) await activeGroup(['wordle', 'paintswirl']);
    // nyt-mini and krillion: 4 each (list order: krillion first); paintswirl: 3.
    expect((await suggestions()).slice(0, 3)).toEqual(['krillion', 'nyt-mini', 'paintswirl']);
  });

  it('my own groups don’t count', async () => {
    for (let i = 0; i < 3; i++) {
      const p = await person(`Pal ${i}`);
      await post(p, 'wordle');
      await group([me, p], ['wordle', 'krillion']);
    }
    expect(await suggestions()).toEqual(without('wordle'));
  });

  it('groups with fewer than 2 members who posted in the last 30 days don’t count', async () => {
    for (let i = 0; i < 3; i++) {
      const a = await person('Active');
      const b = await person('Lapsed');
      const c = await person('Never');
      await post(a, 'wordle');
      await post(b, 'wordle', 40);
      await group([a, b, c], ['wordle', 'krillion']);
    }
    expect(await suggestions()).toEqual(without('wordle'));
  });

  it('only groups sharing a game with my recent posts count', async () => {
    for (let i = 0; i < 3; i++) await activeGroup(['contexto', 'krillion']);
    expect(await suggestions()).toEqual(without('wordle'));
  });

  it('with no recent posts of mine, all active groups count', async () => {
    const newbie = await person('Newbie');
    for (let i = 0; i < 3; i++) await activeGroup(['contexto', 'krillion']);
    expect(await suggestions(newbie)).toEqual(['contexto', 'krillion', ...without('contexto', 'krillion')]);
  });

  it('leaves out games I hid, and games I ever posted, even long ago', async () => {
    await post(me, 'contexto', 200);
    await t.as(me, `insert into hidden_suggestions (game_id) values ('farflung')`);
    for (let i = 0; i < 3; i++) await activeGroup(['wordle', 'farflung', 'contexto']);
    expect(await suggestions()).toEqual(without('wordle', 'contexto', 'farflung'));
  });

  it('signed out: can’t call it, and with no user id it returns nothing', async () => {
    await expect(t.as(null, 'select * from my_game_suggestions()')).rejects.toThrow(/permission denied/);
    // Signed in as a role but with no user id (auth.uid() is null).
    const rows = await t.db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', '', true)`);
      await tx.exec('set local role authenticated');
      return (await tx.query('select * from public.my_game_suggestions()')).rows;
    });
    expect(rows).toEqual([]);
  });

  it('is security definer with a fixed search_path', async () => {
    const [fn] = await t.admin<{ prosecdef: boolean; proconfig: string[] }>(
      `select prosecdef, proconfig from pg_proc where proname = 'my_game_suggestions'`,
    );
    expect(fn!.prosecdef).toBe(true);
    expect(fn!.proconfig).toContain('search_path=""');
  });
});

describe('hidden_suggestions', () => {
  beforeEach(async () => {
    await t.as(me, `insert into hidden_suggestions (game_id) values ('contexto')`);
  });

  const rows = () =>
    t.admin<{ member_id: string; game_id: string }>('select member_id, game_id from hidden_suggestions');

  it('has Row Level Security on', async () => {
    const [r] = await t.admin<{ relrowsecurity: boolean }>(
      `select relrowsecurity from pg_class where oid = 'public.hidden_suggestions'::regclass`,
    );
    expect(r!.relrowsecurity).toBe(true);
  });

  it('I see only my own rows', async () => {
    await t.as(other, `insert into hidden_suggestions (game_id) values ('krillion')`);
    expect(await t.as(me, 'select game_id from hidden_suggestions')).toEqual([{ game_id: 'contexto' }]);
    expect(await t.as(other, 'select game_id from hidden_suggestions')).toEqual([{ game_id: 'krillion' }]);
    expect(await t.as(other, 'select * from hidden_suggestions where member_id = $1', [me])).toEqual([]);
  });

  it('nobody can hide a game for someone else', async () => {
    await expect(
      t.as(other, `insert into hidden_suggestions (member_id, game_id) values ($1, 'krillion')`, [me]),
    ).rejects.toThrow(/row-level security/);
    expect(await rows()).toEqual([{ member_id: me, game_id: 'contexto' }]);
  });

  it('nobody can unhide someone else’s, and nobody can update rows', async () => {
    const deleted = await t.as(other, 'delete from hidden_suggestions where member_id = $1 returning game_id', [me]);
    expect(deleted).toEqual([]);
    await expect(t.as(other, `update hidden_suggestions set member_id = $1`, [other])).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.as(me, `update hidden_suggestions set game_id = 'krillion'`)).rejects.toThrow(/permission denied/);
    expect(await rows()).toEqual([{ member_id: me, game_id: 'contexto' }]);
  });

  it('I can unhide my own, and hiding twice is harmless with on conflict do nothing', async () => {
    await t.as(me, `insert into hidden_suggestions (game_id) values ('contexto') on conflict do nothing`);
    expect(await rows()).toHaveLength(1);
    await t.as(me, `delete from hidden_suggestions where game_id = 'contexto'`);
    expect(await rows()).toEqual([]);
  });

  it('only games on the shipped list can be hidden', async () => {
    await expect(t.as(me, `insert into hidden_suggestions (game_id) values ('not-a-game')`)).rejects.toThrow(
      /foreign key/,
    );
  });

  it('signed out: no access at all', async () => {
    await expect(t.as(null, 'select * from hidden_suggestions')).rejects.toThrow(/permission denied/);
    await expect(
      t.as(null, `insert into hidden_suggestions (member_id, game_id) values ($1, 'wordle')`, [me]),
    ).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'delete from hidden_suggestions')).rejects.toThrow(/permission denied/);
  });
});

describe('suggested_games', () => {
  it('signed-in people can read it, in the list’s order', async () => {
    const list = await t.as<{ game_id: string }>(other, 'select game_id from suggested_games order by position');
    expect(list.map((r) => r.game_id)).toEqual(LIST);
    const positions = await t.as<{ position: number }>(other, 'select position from suggested_games order by position');
    expect(positions.map((r) => r.position)).toEqual(LIST.map((_, i) => i));
  });

  it('is read-only for people, and closed to signed-out callers', async () => {
    await expect(t.as(me, `insert into suggested_games (game_id, position) values ('wordle', 99)`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(t.as(me, 'update suggested_games set position = position + 10')).rejects.toThrow(/permission denied/);
    await expect(t.as(me, 'delete from suggested_games')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from suggested_games')).rejects.toThrow(/permission denied/);
    const [r] = await t.admin<{ relrowsecurity: boolean }>(
      `select relrowsecurity from pg_class where oid = 'public.suggested_games'::regclass`,
    );
    expect(r!.relrowsecurity).toBe(true);
  });
});
