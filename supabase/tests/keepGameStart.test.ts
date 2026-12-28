// @vitest-environment node
// A game keeps its start date in a group when it's removed and added back
// (20261228000000_keep_game_start.sql), so the group's history isn't cut short.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

const START = '2026-11-01T12:00:00Z';

let t: TestDb;
let ana: string;
let group: string;

const newGroup = async () =>
  (await t.as<{ id: string }>(ana, `select create_group('Crew', '{krillion}') as id`))[0]!.id;
const remove = (id: string, game = 'krillion') =>
  t.as(ana, 'delete from group_games where group_id = $1 and game_id = $2', [id, game]);
const add = (id: string, game = 'krillion') => t.as(ana, 'select add_group_games($1, $2)', [id, [game]]);

/** Whether the game has its original date (START), a fresh one, or isn't in the group. */
async function startOf(id: string, game = 'krillion') {
  const [row] = await t.admin<{ start: string }>(
    `select case when added_at = $3 then 'original' when added_at > now() - interval '1 hour' then 'fresh' else 'other' end as start
     from group_games where group_id = $1 and game_id = $2`,
    [id, game, START],
  );
  return row?.start;
}
const remembered = async (id: string) =>
  (await t.admin('select 1 from private.removed_group_games where group_id = $1', [id])).length;

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);

beforeEach(async () => {
  ana = await t.createUser();
  await t.as(ana, `insert into profiles (id, display_name) values ($1, 'Ana')`, [ana]);
  group = await newGroup();
  await t.admin('update group_games set added_at = $2 where group_id = $1', [group, START]);
});

it('keeps the date however many times the game is removed and added back', async () => {
  for (let i = 0; i < 2; i++) {
    await remove(group);
    expect(await startOf(group)).toBeUndefined();
    await add(group);
    expect(await startOf(group)).toBe('original');
  }
});

it('counts the older scores again', async () => {
  await t.admin('update group_members set joined_at = $2 where group_id = $1', [group, START]);
  await t.admin('alter table posts disable trigger user');
  await t.admin(
    `insert into posts (member_id, game_id, puzzle_id, day, value, text) values ($1, 'krillion', '1', '2026-11-02', 100, 'x')`,
    [ana],
  );
  await t.admin('alter table posts enable trigger user');
  await remove(group);
  await add(group);
  expect(await t.as(ana, `select * from group_day($1, '2026-11-02')`, [group])).toHaveLength(1);
});

it('gives a new date to a game or a group that’s new to it', async () => {
  await remove(group);
  await add(group, 'contexto');
  expect(await startOf(group, 'contexto')).toBe('fresh');
  expect(await startOf(await newGroup())).toBe('fresh');
});

it('still deletes a group when its last person leaves, and forgets its games', async () => {
  await add(group, 'contexto');
  await remove(group, 'contexto');
  expect(await remembered(group)).toBe(1);
  await t.as(ana, 'delete from group_members where group_id = $1 and member_id = $2', [group, ana]);
  expect(await t.admin('select 1 from groups where id = $1', [group])).toEqual([]);
  expect(await remembered(group)).toBe(0);
});

it('still deletes a game from the library that a group plays', async () => {
  await t.admin(`insert into games (id, name, direction, kind) values ('gone', 'Gone', 'higher', 'builtin')`);
  await add(group, 'gone');
  await t.admin(`delete from games where id = 'gone'`);
  expect(await startOf(group, 'gone')).toBeUndefined();
  expect(await remembered(group)).toBe(0);
});

it('keeps the remembered dates out of reach', async () => {
  for (const user of [ana, null]) {
    await expect(t.as(user, 'select * from private.removed_group_games')).rejects.toThrow(/permission denied/);
    await expect(
      t.as(user, `insert into private.removed_group_games values ($1, 'krillion', '2020-01-01')`, [group]),
    ).rejects.toThrow(/permission denied/);
  }
});
