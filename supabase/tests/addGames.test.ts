// @vitest-environment node
// Adding games to a group that already exists: library games, and new
// paste-and-tap games, which also go into the shared library.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // creates the group
let ben: string; // joins it
let cy: string; // outsider
let group: string;

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

const groupGames = () =>
  t.admin<{ game_id: string; position: number }>(
    'select game_id, position from group_games where group_id = $1 order by position',
    [group],
  );

function addCustom(member: string | null, name = 'Quordle', overrides: Partial<Record<string, unknown>> = {}) {
  const args = { group, name, direction: 'lower', match: 'Daily Quordle', score: 1, puzzle: 0, ...overrides };
  return t.as<{ id: string }>(member, 'select add_custom_game($1, $2, $3, $4, $5, $6) as id', [
    args.group,
    args.name,
    args.direction,
    args.match,
    args.score,
    args.puzzle,
  ]);
}

beforeEach(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  ben = await t.createUser();
  cy = await t.createUser();
  await profile(ana, 'Ana');
  await profile(ben, 'Ben');
  await profile(cy, 'Cy');
  const [row] = await t.as<{ id: string }>(ana, 'select create_group($1, $2) as id', ['Lunch', ['wordle']]);
  group = row!.id;
  const [code] = await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [group]);
  await t.as(ben, 'select join_group($1)', [code!.invite_code]);
}, 30_000);

describe('adding library games', () => {
  it('any member adds them to the end, in order, skipping ones the group has', async () => {
    const [added] = await t.as<{ n: number }>(ben, 'select add_group_games($1, $2) as n', [
      group,
      ['krillion', 'wordle', 'nyt-mini', 'krillion', 'not-a-game'],
    ]);
    expect(added!.n).toBe(2);
    expect(await groupGames()).toEqual([
      { game_id: 'wordle', position: 0 },
      { game_id: 'krillion', position: 1 },
      { game_id: 'nyt-mini', position: 2 },
    ]);
  });

  it('outsiders can’t add games to a group', async () => {
    await expect(t.as(cy, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow(/Only members/);
    await expect(t.as(null, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow();
    expect(await groupGames()).toHaveLength(1);
  });

  it('someone removed from the group can’t add games to it any more', async () => {
    await t.as(ana, 'select remove_member($1, $2)', [group, ben]);
    await expect(t.as(ben, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow(/Only members/);
    await expect(addCustom(ben)).rejects.toThrow(/Only members/);
    expect(await groupGames()).toHaveLength(1);
  });

  it('members can’t insert into the list directly any more', async () => {
    await expect(
      t.as(ana, `insert into group_games (group_id, game_id) values ($1, 'krillion')`, [group]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('adding a new game', () => {
  it('puts it in the shared library and at the end of the group’s list', async () => {
    const [row] = await addCustom(ben);
    expect(await groupGames()).toEqual([
      { game_id: 'wordle', position: 0 },
      { game_id: row!.id, position: 1 },
    ]);
    // Everyone signed in sees it in the library, outsiders included.
    expect(
      await t.as(cy, 'select name, direction, kind, match_text, score_index, puzzle_index from games where id = $1', [
        row!.id,
      ]),
    ).toEqual([
      {
        name: 'Quordle',
        direction: 'lower',
        kind: 'custom',
        match_text: 'Daily Quordle',
        score_index: 1,
        puzzle_index: 0,
      },
    ]);
  });

  it('allows no puzzle number', async () => {
    const [row] = await addCustom(ana, 'Quordle', { puzzle: null });
    expect(await t.admin('select puzzle_index from games where id = $1', [row!.id])).toEqual([{ puzzle_index: null }]);
  });

  it('can go into the library only, for a group still being created', async () => {
    const [row] = await addCustom(cy, 'Quordle', { group: null });
    expect(await t.as(cy, 'select name from games where id = $1', [row!.id])).toEqual([{ name: 'Quordle' }]);
    expect(await t.admin('select * from group_games where game_id = $1', [row!.id])).toEqual([]);
    await expect(addCustom(null, 'Bandle', { group: null })).rejects.toThrow(/permission denied/);
  });

  it('outsiders can’t add one through a group they aren’t in', async () => {
    await expect(addCustom(cy)).rejects.toThrow(/Only members/);
    expect(await t.admin(`select id from games where kind = 'custom'`)).toEqual([]);
  });

  it('refuses a name already in the library, whatever the capitals', async () => {
    await expect(addCustom(ana, ' wordle ')).rejects.toThrow(/already a game called that/);
    await addCustom(ana, 'Quordle');
    await expect(addCustom(ben, 'QUORDLE')).rejects.toThrow(/already a game called that/);
  });

  it('checks the rule: direction, lengths, numbers, and score ≠ puzzle', async () => {
    await expect(addCustom(ana, 'A', { direction: 'sideways' })).rejects.toThrow(/check constraint/);
    await expect(addCustom(ana, 'B', { match: 'Q' })).rejects.toThrow(/check constraint/);
    await expect(addCustom(ana, 'x'.repeat(41))).rejects.toThrow(/check constraint/);
    await expect(addCustom(ana, 'C', { score: 200 })).rejects.toThrow(/check constraint/);
    await expect(addCustom(ana, 'D', { score: -1 })).rejects.toThrow(/check constraint/);
    await expect(addCustom(ana, 'E', { score: 2, puzzle: 2 })).rejects.toThrow(/must be different/);
    expect(await t.admin(`select id from games where kind = 'custom'`)).toEqual([]);
  });

  it('allows up to 10 new games a person a day', async () => {
    for (let i = 0; i < 10; i++) await addCustom(ana, `Game ${i}`);
    await expect(addCustom(ana, 'Game 10')).rejects.toThrow(/up to 10 new games a day/);
    await expect(addCustom(ben, 'Game 10')).resolves.toHaveLength(1);
  });

  it('new games can be posted to like any other', async () => {
    const [row] = await addCustom(ana);
    const day = new Date().toISOString().slice(0, 10);
    await t.as(
      ben,
      `insert into posts (game_id, puzzle_id, day, value, failed, text) values ($1, '1042', $2, 27, false, 'Daily Quordle 1042 27')`,
      [row!.id, day],
    );
    expect(await t.as(ana, 'select value from posts where game_id = $1', [row!.id])).toEqual([{ value: '27' }]);
  });
});
