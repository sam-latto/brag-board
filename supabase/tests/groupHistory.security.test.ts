// @vitest-environment node
// Ways around the limits on a group's history: after losing access, through the
// helpers behind it, and by changing the dates that decide which scores count.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addDays } from '../../src/lib/dates';
import { createTestDb, migrationSql, type TestDb } from './harness';

const TODAY = '2026-12-27';
const OLD_DAY = addDays(TODAY, -40);

let t: TestDb;
let ana: string; // started the group
let ben: string; // a member, with one score on OLD_DAY
let eve: string; // not a member
let group: string;

async function newPerson(name: string) {
  const id = await t.createUser();
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

async function expectNoAccess(as: string, target: string | null) {
  const calls: [string, unknown[]][] = [
    ['select group_history($1, $2)', [target, TODAY]],
    ['select * from group_game_days($1, $2, $3)', [target, 'krillion', TODAY]],
    ['select * from group_day($1, $2)', [target, OLD_DAY]],
  ];
  for (const [sql, params] of calls) await expect(t.as(as, sql, params)).rejects.toThrow(/Only members/);
}
const oldPosts = (as: string) => t.as(as, 'select * from group_day($1, $2)', [group, OLD_DAY]);

beforeAll(async () => {
  t = await createTestDb();
  // The day and score checks are for real posting; these tests need old days.
  await t.admin('alter table posts disable trigger user');
}, 60_000);

/** Everyone joined, and the game was added, on OLD_DAY, so Ben's score counts. */
beforeEach(async () => {
  [ana, ben, eve] = [await newPerson('Ana'), await newPerson('Ben'), await newPerson('Eve')];
  const [row] = await t.as<{ id: string }>(ana, `select create_group('Crew', '{krillion}') as id`);
  group = row!.id;
  const start = `${OLD_DAY}T12:00:00Z`;
  await t.admin('insert into group_members values ($1, $2)', [group, ben]);
  await t.admin('update group_members set joined_at = $2 where group_id = $1', [group, start]);
  await t.admin('update group_games set added_at = $2 where group_id = $1', [group, start]);
  await t.admin(
    `insert into posts (member_id, game_id, puzzle_id, day, value, text) values ($1, 'krillion', '1', $2, 100, 'x')`,
    [ben, OLD_DAY],
  );
  expect(await oldPosts(ana)).toHaveLength(1);
});

describe('losing access', () => {
  it('happens at once when someone is removed', async () => {
    expect(await oldPosts(ben)).toHaveLength(1);
    await t.as(ana, 'select remove_member($1, $2)', [group, ben]);
    await expectNoAccess(ben, group);
    expect(await oldPosts(ana)).toEqual([]);
  });

  it('happens at once when someone leaves', async () => {
    await t.as(ben, 'delete from group_members where group_id = $1 and member_id = $2', [group, ben]);
    await expectNoAccess(ben, group);
  });
});

it('gives nothing for a group that’s missing or isn’t given', async () => {
  await expectNoAccess(ana, crypto.randomUUID());
  await expectNoAccess(ana, null);
});

it('keeps the helpers out of reach, even for the group’s own members', async () => {
  for (const user of [ana, eve, null]) {
    await expect(t.as(user, 'select * from private.group_posts($1)', [group])).rejects.toThrow(/permission denied/);
    await expect(t.as(user, 'select private.require_group_member($1)', [group])).rejects.toThrow(/permission denied/);
  }
});

describe('nobody can widen what counts', () => {
  const LONG_AGO = '2020-01-01T00:00:00Z';
  /** Tries it, whether the database refuses or quietly changes nothing. */
  const attempt = (as: string, sql: string, params: unknown[]) => t.as(as, sql, params).catch(() => []);

  it('by changing when a game was added', async () => {
    await t.admin('update group_games set added_at = $2 where group_id = $1', [group, `${TODAY}T12:00:00Z`]);
    const upsert = `insert into group_games (group_id, game_id, added_at) values ($1, 'krillion', $2)
      on conflict (group_id, game_id) do update set added_at = excluded.added_at`;
    for (const user of [ana, ben, eve]) {
      await attempt(user, 'update group_games set added_at = $2 where group_id = $1', [group, LONG_AGO]);
      await attempt(user, upsert, [group, LONG_AGO]);
    }
    expect(await oldPosts(ana)).toEqual([]);
  });

  it('by adding a game with an earlier date', async () => {
    const insert = `insert into group_games (group_id, game_id, added_at) values ($1, 'contexto', $2)`;
    await expect(t.as(ana, insert, [group, LONG_AGO])).rejects.toThrow(/row-level security/);
  });

  it('by changing when they joined', async () => {
    await t.admin('update group_members set joined_at = $2 where group_id = $1', [group, `${TODAY}T12:00:00Z`]);
    for (const user of [ana, ben]) {
      await attempt(user, 'update group_members set joined_at = $2 where group_id = $1', [group, LONG_AGO]);
    }
    expect(await oldPosts(ana)).toEqual([]);
  });
});

it('keeps who can call group_history() when a later migration replaces it', async () => {
  const file = '20261229000000_average_scores.sql';
  const old = await createTestDb({ before: file });
  const guards = async () =>
    (
      await old.admin(
        `select prosecdef as definer, proconfig as config, provolatile as volatility, proowner::text as owner,
           has_function_privilege('anon', oid, 'execute') as anon,
           has_function_privilege('authenticated', oid, 'execute') as authenticated,
           proacl::text as acl
         from pg_proc where pronamespace = 'public'::regnamespace and proname = 'group_history'`,
      )
    ).map((row) => ({ ...row }));
  const before = await guards();
  expect(before).toEqual([
    expect.objectContaining({ definer: true, config: ['search_path=""'], anon: false, authenticated: true }),
  ]);
  await old.db.exec(migrationSql(file));
  expect(await guards()).toEqual(before);
}, 60_000);
