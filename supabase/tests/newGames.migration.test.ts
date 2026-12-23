// @vitest-environment node
// Applying 20261223000000_new_builtin_games.sql to a database people already use:
// nothing is lost, and a game already named like a new one stops it cleanly.
import { beforeEach, expect, it } from 'vitest';
import { SUGGESTIONS } from '../../src/games/suggestions';
import { createTestDb, migrationSql, type TestDb } from './harness';

const FILE = '20261223000000_new_builtin_games.sql';
const TODAY = new Date().toISOString().slice(0, 10);

let t: TestDb;
let ana: string;
let ben: string;
let group: string;

const customGame = async (name: string, match: string) => {
  const [row] = await t.as<{ id: string }>(
    ana,
    `select add_custom_game($1, $2, 'higher', $3, 1::smallint, 0::smallint) as id`,
    [group, name, match],
  );
  return row!.id;
};
const post = (user: string, game: string, puzzle: string, value: number) =>
  t.as(user, `insert into posts (game_id, puzzle_id, day, value, text) values ($1, $2, $3, $4, 'a result')`, [
    game,
    puzzle,
    TODAY,
    value,
  ]);

/** Everything in the tables, and the score check, to compare before and after. */
async function snapshot() {
  const tables = ['profiles', 'groups', 'group_members', 'group_games', 'games', 'posts', 'hidden_suggestions'];
  const rows: Record<string, unknown[]> = {};
  for (const table of tables) rows[table] = await t.admin(`select * from ${table} x order by x::text`);
  rows.suggested_games = await t.admin('select * from suggested_games order by position');
  rows.check = await t.admin(`select prosrc from pg_proc where proname = 'check_post_score'`);
  return rows;
}

beforeEach(async () => {
  t = await createTestDb({ before: FILE });
  ana = await t.createUser();
  ben = await t.createUser();
  for (const [id, name] of [
    [ana, 'Ana'],
    [ben, 'Ben'],
  ])
    await t.as(id!, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  await t.as(ana, `select create_group('Crew', array['krillion', 'wordle'])`);
  const [row] = await t.admin<{ id: string; invite_code: string }>('select id, invite_code from groups');
  group = row!.id;
  await t.as(ben, 'select join_group($1)', [row!.invite_code]);
  const quordle = await customGame('Quordle', 'Quordle #');
  await post(ana, 'krillion', '155', 295);
  await post(ben, 'krillion', '155', 100);
  await post(ana, quordle, '9', 20);
  await t.as(ana, `insert into hidden_suggestions (game_id) values ('contexto'), ('wordle')`);
  await t.as(ben, `insert into hidden_suggestions (game_id) values ('farflung')`);
}, 60_000);

it('starts from the old database', async () => {
  expect(await t.admin(`select 1 from games where id = 'strands'`)).toEqual([]);
  expect(await t.admin('select 1 from suggested_games')).toHaveLength(7);
});

it('keeps every group, post and hidden suggestion, and adds only the four games', async () => {
  const before = await snapshot();
  await t.db.exec(migrationSql(FILE));
  const after = await snapshot();

  for (const table of ['profiles', 'groups', 'group_members', 'group_games', 'posts', 'hidden_suggestions'])
    expect(after[table], table).toEqual(before[table]);
  expect(after.games).toEqual(expect.arrayContaining(before.games!));
  expect(after.games).toHaveLength(before.games!.length + 4);
  expect(after.suggested_games).toEqual(SUGGESTIONS.map((s, position) => ({ game_id: s.gameId, position })));
});

it('hidden and posted games stay off the suggestions, with the new ones first', async () => {
  await t.db.exec(migrationSql(FILE));
  const order = await t.as<{ game_id: string }>(ana, 'select game_id from my_game_suggestions()');
  expect(order.map((r) => r.game_id)).toEqual(
    SUGGESTIONS.map((s) => s.gameId).filter((id) => !['contexto', 'wordle', 'krillion'].includes(id)),
  );
});

it('an existing group can add and post a new game, and old rules still hold', async () => {
  await t.db.exec(migrationSql(FILE));
  await t.as(ana, `select add_group_games($1, array['jinxed'])`, [group]);
  await post(ana, 'jinxed', '57', 32000);
  const seen = await t.as<{ value: string }>(ben, `select value from posts where game_id = 'jinxed'`);
  expect(seen.map((r) => Number(r.value))).toEqual([32000]);
  await expect(post(ben, 'farflung', '74', 501)).rejects.toThrow(/possible score/);
  await expect(post(ben, 'krillion', '155', 100)).rejects.toThrow(/unique|duplicate/);
});

it.each(['Strands', ' ＫＡＲＭＡＮ', 'connections', 'JINXED'])(
  'a custom game already named “%s” stops it, changing nothing',
  async (name) => {
    const id = await customGame(name, 'Some Game #');
    await post(ana, id, '3', 7);
    const before = await snapshot();
    await expect(t.db.exec(migrationSql(FILE))).rejects.toThrow(/games_name_unique/);
    await t.db.exec('rollback');
    expect(await snapshot()).toEqual(before);
  },
);

it('custom games with other names for the new ones survive, with their posts', async () => {
  // The names the app suggests for these games when they're added by pasting a result.
  const karman = await customGame('KÁRMÁN', 'KÁRMÁN #');
  const jinxed = await customGame('Jinxed Daily Brew', 'Jinxed Daily Brew #');
  await post(ana, karman, '78', 16);
  await post(ben, jinxed, '57', 32000);
  const before = await snapshot();
  await t.db.exec(migrationSql(FILE));
  const after = await snapshot();
  expect(after.posts).toEqual(before.posts);
  expect(after.group_games).toEqual(before.group_games);
});
