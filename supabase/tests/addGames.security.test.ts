// @vitest-environment node
// Security checks for adding games (20261218000300_add_games.sql): who can call
// the functions, what they can reach, and whether the rules and limits hold
// when someone calls the API directly instead of using the app.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // starts the group
let ben: string; // joins it
let cy: string; // outsider with a group of their own
let group: string;
let cyGroup: string;

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

const gamesOf = async (g: string) =>
  (
    await t.admin<{ game_id: string }>('select game_id from group_games where group_id = $1 order by position', [g])
  ).map((r) => r.game_id);

function addCustom(
  member: string | null,
  name: string,
  overrides: Partial<{
    group: string | null;
    direction: string;
    match: string;
    score: number;
    puzzle: number | null;
  }> = {},
) {
  const a = { group, direction: 'higher', match: 'Daily Thing', score: 1, puzzle: 0, ...overrides };
  return t.as<{ id: string }>(member, 'select add_custom_game($1, $2, $3, $4, $5, $6) as id', [
    a.group,
    name,
    a.direction,
    a.match,
    a.score,
    a.puzzle,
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
  const [mine] = await t.as<{ id: string }>(cy, 'select create_group($1, $2) as id', ['Cy’s', ['wordle']]);
  cyGroup = mine!.id;
}, 30_000);

describe('who can call the add-games functions', () => {
  it('signed-out callers have no execute right at all', async () => {
    await expect(t.as(null, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      t.as(null, `select add_custom_game(null, 'X', 'higher', 'Daily X', 1::smallint, 0::smallint)`),
    ).rejects.toThrow(/permission denied/);
  });

  it('both are security definer with an empty search_path', async () => {
    const rows = await t.admin<{ proname: string; prosecdef: boolean; proconfig: string[] | null }>(
      `select proname, prosecdef, proconfig from pg_proc
       where proname in ('add_group_games', 'add_custom_game') and pronamespace = 'public'::regnamespace`,
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.prosecdef).toBe(true);
      expect(row.proconfig).toContain('search_path=""');
    }
  });

  it('an outsider can’t add to a group, even one they could guess the id of, and learns nothing', async () => {
    await expect(t.as(cy, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow(/Only members/);
    // A group that doesn't exist gives the same answer as one that does.
    await expect(
      t.as(cy, 'select add_group_games($1, $2)', ['00000000-0000-4000-8000-000000000000', ['krillion']]),
    ).rejects.toThrow(/Only members/);
    expect(await gamesOf(group)).toEqual(['wordle']);
  });

  it('a member of another group can’t reach this one through add_custom_game', async () => {
    await expect(addCustom(cy, 'Thing', { group })).rejects.toThrow(/Only members/);
    expect(await gamesOf(group)).toEqual(['wordle']);
    // ...and nothing went into the library either.
    expect(await t.admin(`select id from games where kind = 'custom'`)).toEqual([]);
  });

  it('an outsider can’t remove a group’s games', async () => {
    const removed = await t.as(cy, 'delete from group_games where group_id = $1 returning game_id', [group]);
    expect(removed).toEqual([]);
    expect(await gamesOf(group)).toEqual(['wordle']);
  });

  it('a member who didn’t start the group can remove several games, from that group only', async () => {
    await t.as(ana, 'select add_group_games($1, $2)', [group, ['krillion', 'contexto']]);
    // Ben is in both groups, and both play Wordle.
    const [code] = await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [cyGroup]);
    await t.as(ben, 'select join_group($1)', [code!.invite_code]);
    await t.as(ben, 'delete from group_games where group_id = $1 and game_id = any($2)', [
      group,
      ['wordle', 'krillion'],
    ]);
    expect(await gamesOf(group)).toEqual(['contexto']);
    expect(await gamesOf(cyGroup)).toEqual(['wordle']);
  });

  it('even an unfiltered delete can’t reach a group you’re not in', async () => {
    await t.as(ben, 'delete from group_games');
    expect(await gamesOf(group)).toEqual([]);
    expect(await gamesOf(cyGroup)).toEqual(['wordle']);
  });

  it('a removed or departed member loses access straight away', async () => {
    await t.as(ben, 'delete from group_members where group_id = $1 and member_id = $2', [group, ben]);
    await expect(t.as(ben, 'select add_group_games($1, $2)', [group, ['krillion']])).rejects.toThrow(/Only members/);
    await expect(addCustom(ben, 'Thing')).rejects.toThrow(/Only members/);
    await t.as(ben, 'delete from group_games where group_id = $1', [group]);
    expect(await gamesOf(group)).toEqual(['wordle']);
  });
});

describe('the shared library can only change through add_custom_game', () => {
  it('nobody can insert, update or delete games directly', async () => {
    await expect(
      t.as(
        ana,
        `insert into games (id, name, direction, kind, match_text, score_index, created_by)
         values ('evil', 'Evil', 'higher', 'custom', 'Evil game', 0, $1)`,
        [ana],
      ),
    ).rejects.toThrow(/row-level security|permission denied/);
    const [row] = await addCustom(ana, 'Thing');
    const updated = await t.as(ana, `update games set match_text = 'Wordle' where id = $1 returning id`, [row!.id]);
    expect(updated).toEqual([]);
    const deleted = await t.as(ana, `delete from games where id = $1 returning id`, [row!.id]);
    expect(deleted).toEqual([]);
    // Built-in games can't be rewritten either.
    expect(await t.as(ana, `update games set direction = 'higher' where id = 'wordle' returning id`)).toEqual([]);
  });

  it('always makes a custom game, owned by the caller, with a server-made id', async () => {
    const [row] = await addCustom(ana, 'Thing', { group: null });
    const [game] = await t.admin<{ id: string; kind: string; created_by: string }>(
      'select id, kind, created_by from games where id = $1',
      [row!.id],
    );
    expect(game).toMatchObject({ kind: 'custom', created_by: ana });
    expect(game!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('still hides who added a game', async () => {
    const [row] = await addCustom(ana, 'Thing', { group: null });
    await expect(t.as(cy, 'select created_by from games where id = $1', [row!.id])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('a new game can’t pose as another', () => {
  it.each([
    ['a capitalised built-in name', 'WORDLE'],
    ['a built-in name with spaces around it', '  Wordle  '],
    ['a built-in name with a non-breaking space', 'Wordle\u00a0'],
    ['a built-in name with a zero-width space', 'Word\u200ble'],
    ['a built-in name with a tab inside', 'NYT\tMini'],
    ['a built-in name with a full-width letter', 'Ｗordle'],
  ])('refuses %s', async (_label, name) => {
    await expect(addCustom(ana, name)).rejects.toThrow(
      /already a game called that|check constraint|Use letters, numbers and spaces/,
    );
  });

  it('refuses names and match text with line breaks or control characters', async () => {
    await expect(addCustom(ana, 'Two\nLines')).rejects.toThrow();
    await expect(addCustom(ana, 'Bell\u0007')).rejects.toThrow();
    await expect(addCustom(ana, 'Thing', { match: 'Daily\u0000Thing' })).rejects.toThrow();
  });
});

describe('add_group_games is careful with what it’s given', () => {
  it('the same id twice in one call adds it once instead of failing', async () => {
    const [added] = await t.as<{ n: number }>(ana, 'select add_group_games($1, $2) as n', [
      group,
      ['krillion', 'krillion'],
    ]);
    expect(added!.n).toBe(1);
    expect(await gamesOf(group)).toEqual(['wordle', 'krillion']);
  });

  it('ignores null and empty lists', async () => {
    const [none] = await t.as<{ n: number }>(ana, 'select add_group_games($1, $2) as n', [group, []]);
    expect(none!.n).toBe(0);
    const [nulls] = await t.as<{ n: number }>(ana, 'select add_group_games($1, null) as n', [group]);
    expect(nulls!.n ?? 0).toBe(0);
  });

  it('adding games to one group leaves the other groups alone', async () => {
    await t.as(ana, 'select add_group_games($1, $2)', [group, ['krillion', 'farflung']]);
    expect(await gamesOf(cyGroup)).toEqual(['wordle']);
  });

  it('a huge list of ids still stops at 50 games a group', async () => {
    for (let i = 0; i < 6; i++) await addCustom([ana, ben][i % 2]!, `Lib ${i}`, { group: null });
    const ids = (await t.admin<{ id: string }>('select id from games')).map((r) => r.id);
    expect(ids.length).toBeGreaterThan(10);
    await t.admin(
      `insert into games (name, direction, kind, match_text, score_index)
       select 'Filler ' || n, 'higher', 'custom', 'Filler game', 0 from generate_series(1, 60) n`,
    );
    const all = (await t.admin<{ id: string }>('select id from games')).map((r) => r.id);
    await expect(t.as(ana, 'select add_group_games($1, $2)', [group, all])).rejects.toThrow(/up to 50 games/);
    expect(await gamesOf(group)).toEqual(['wordle']);
  });
});

describe('the 10 new games a day limit', () => {
  it('counts library-only games too, so a null group isn’t a way around it', async () => {
    for (let i = 0; i < 5; i++) await addCustom(ana, `Lib ${i}`, { group: null });
    for (let i = 0; i < 5; i++) await addCustom(ana, `Grp ${i}`);
    await expect(addCustom(ana, 'One more', { group: null })).rejects.toThrow(/up to 10 new games a day/);
    await expect(addCustom(ana, 'One more')).rejects.toThrow(/up to 10 new games a day/);
  });

  it('a refused game (bad rule, taken name) doesn’t use up the allowance', async () => {
    for (let i = 0; i < 5; i++) await expect(addCustom(ana, 'Wordle')).rejects.toThrow();
    for (let i = 0; i < 10; i++) await addCustom(ana, `Game ${i}`, { group: null });
  });

  it('a group at 50 games refuses a new one and doesn’t leave it in the library', async () => {
    await t.admin(
      `insert into games (id, name, direction, kind, match_text, score_index)
       select 'f' || n, 'Filler ' || n, 'higher', 'custom', 'Filler game', 0 from generate_series(1, 49) n`,
    );
    await t.admin(
      `insert into group_games (group_id, game_id, position) select $1, 'f' || n, n from generate_series(1, 49) n`,
      [group],
    );
    await expect(addCustom(ben, 'One too many')).rejects.toThrow(/up to 50 games/);
    expect(await t.admin(`select id from games where name = 'One too many'`)).toEqual([]);
  });
});

describe('custom games and posting', () => {
  it('a custom game’s posts still can’t claim to be failed', async () => {
    const [row] = await addCustom(ana, 'Thing');
    const day = new Date().toISOString().slice(0, 10);
    await expect(
      t.as(
        ana,
        `insert into posts (game_id, puzzle_id, day, value, failed, text) values ($1, '1', $2, null, true, 'Daily Thing 1')`,
        [row!.id, day],
      ),
    ).rejects.toThrow(/can be failed/);
  });
});
