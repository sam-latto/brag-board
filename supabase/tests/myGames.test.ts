// @vitest-environment node
// My games: each person's own list, filled in by posting or by adding a game.
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, migrationSql, type TestDb } from './harness';

const MIGRATION = '20261224000000_my_games.sql';
const KEY = `bb_${'a'.repeat(32)}`;

let t: TestDb;
let ana: string;
let ben: string; // shares a group with Ana

async function person(db: TestDb, name: string) {
  const id = await db.createUser();
  await db.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

const post = (db: TestDb, who: string, game: string, puzzle: string, value = 300) =>
  db.as(who, `insert into posts (game_id, puzzle_id, day, value, text) values ($1, $2, current_date, $3, 'x')`, [
    game,
    puzzle,
    value,
  ]);

const myGames = async (who: string) =>
  (await t.as<{ game_id: string }>(who, 'select game_id from my_games order by game_id')).map((r) => r.game_id);

const addMine = (who: string | null, name: string, match = `${name} #`) =>
  t.as<{ id: string }>(who, 'select add_my_custom_game($1, $2, $3, $4, $5) as id', [name, 'higher', match, 1, 0]);

beforeAll(async () => {
  t = await createTestDb();
  ana = await person(t, 'Ana');
  ben = await person(t, 'Ben');
  await t.as(ana, 'select create_group($1, $2)', ['Lunch', ['wordle']]);
  const [group] = await t.admin<{ invite_code: string }>('select invite_code from groups');
  await t.as(ben, 'select join_group($1)', [group!.invite_code]);
}, 30_000);

describe('my_games', () => {
  it('gets a game when you post it, once, including through the Shortcut', async () => {
    const cy = await person(t, 'Cy');
    await post(t, cy, 'krillion', '1');
    expect(await myGames(cy)).toEqual(['krillion']);

    await t.as(cy, 'select set_posting_key($1)', [KEY]);
    await t.as(null, `select post_with_key($1, 'farflung', '9', current_date, 100, false, 'x')`, [KEY]);
    await t.as(
      cy,
      `insert into posts (game_id, puzzle_id, day, value, text)
                    values ('krillion', '0', current_date - 1, 200, 'x')`,
    );
    expect(await myGames(cy)).toEqual(['farflung', 'krillion']);
  });

  it('is only yours to read and add to, even from people in your group', async () => {
    await t.as(ana, `insert into my_games (game_id) values ('contexto')`);
    expect(await myGames(ana)).toEqual(['contexto']);
    expect(await myGames(ben)).toEqual([]);
    await expect(t.as(ben, `insert into my_games (member_id, game_id) values ($1, 'krillion')`, [ana])).rejects.toThrow(
      /row-level security/,
    );
    await expect(t.as(null, 'select * from my_games')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, `insert into my_games (game_id) values ('krillion')`)).rejects.toThrow(/permission denied/);
  });

  it('can’t be changed or cleared, and takes only real games', async () => {
    await expect(t.as(ana, `update my_games set game_id = 'wordle'`)).rejects.toThrow(/permission denied/);
    await expect(t.as(ana, 'delete from my_games')).rejects.toThrow(/permission denied/);
    await expect(t.as(ana, `insert into my_games (game_id) values ('nope')`)).rejects.toThrow(/foreign key/);
  });
});

describe('add_my_custom_game', () => {
  it('adds the game to the library and your list, and to no group', async () => {
    const [added] = await addMine(ben, 'Tile Trail');
    expect(await myGames(ben)).toEqual([added!.id]);
    expect(await t.as(ana, 'select name, match_text from games where id = $1', [added!.id])).toEqual([
      { name: 'Tile Trail', match_text: 'Tile Trail #' },
    ]);
    expect(await t.admin('select 1 from group_games where game_id = $1', [added!.id])).toEqual([]);
  });

  it('keeps the library’s rules: unique names and signing in', async () => {
    await expect(addMine(ana, 'Wordle')).rejects.toThrow(/already a game called that/);
    await expect(addMine(null, 'Signed Out')).rejects.toThrow(/permission denied/);
  });

  it('saves nothing without a profile', async () => {
    const nameless = await t.createUser();
    await expect(addMine(nameless, 'Half Saved')).rejects.toThrow();
    expect(await t.admin(`select 1 from games where name = 'Half Saved'`)).toEqual([]);
  });

  it('counts towards the 10 new games a day', async () => {
    const dee = await person(t, 'Dee');
    for (let i = 0; i < 10; i++) await addMine(dee, `Dee Game ${String.fromCharCode(65 + i)}`);
    await expect(addMine(dee, 'Dee Game Z')).rejects.toThrow(/up to 10 new games a day/);
  });
});

it('fills in the games people posted before it', async () => {
  const old = await createTestDb({ before: MIGRATION });
  const eve = await person(old, 'Eve');
  await post(old, eve, 'krillion', '1');
  await old.db.exec(migrationSql(MIGRATION));
  expect(await old.as(eve, 'select game_id from my_games')).toEqual([{ game_id: 'krillion' }]);
}, 30_000);
