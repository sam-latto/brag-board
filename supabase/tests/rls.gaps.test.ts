// @vitest-environment node
// Row Level Security cases not covered in rls.test.ts: what outsiders can do to
// a group they found out about, what happens after leaving, and whether the
// server backs up the app's own length and format checks.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // creates the group
let ben: string; // joins it
let cy: string; // outsider

const today = () => new Date().toISOString().slice(0, 10);
// The Wordle number for a day, so posts pass the server's puzzle-to-day check.
const wordleFor = (day: string) => String(Math.round((Date.parse(day) - Date.parse('2021-06-19')) / 86_400_000));

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

async function createGroup(owner: string, name = 'Lunch Crew', games = ['wordle', 'nyt-mini']) {
  const [row] = await t.as<{ id: string }>(owner, 'select create_group($1, $2) as id', [name, games]);
  const [code] = await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [row!.id]);
  return { id: row!.id, code: code!.invite_code };
}

async function post(member: string, gameId = 'wordle', puzzle = wordleFor(today()), value: number | null = 4) {
  await t.as(
    member,
    `insert into posts (game_id, puzzle_id, day, value, failed, text) values ($1, $2, $3, $4, $5, 'shared text')`,
    [gameId, puzzle, today(), value, value === null],
  );
}

beforeEach(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  ben = await t.createUser();
  cy = await t.createUser();
  await profile(ana, 'Ana');
  await profile(ben, 'Ben');
  await profile(cy, 'Cy');
}, 30_000);

describe('outsiders who know a group’s id', () => {
  it('can’t rename it', async () => {
    const group = await createGroup(ana);
    await t.as(cy, `update groups set name = 'Hacked' where id = $1`, [group.id]);
    expect(await t.admin('select name from groups where id = $1', [group.id])).toEqual([{ name: 'Lunch Crew' }]);
  });

  it('can’t add or remove its games', async () => {
    const group = await createGroup(ana);
    await expect(
      t.as(cy, `insert into group_games (group_id, game_id) values ($1, 'krillion')`, [group.id]),
    ).rejects.toThrow(/row-level security/);
    await t.as(cy, 'delete from group_games where group_id = $1', [group.id]);
    expect(await t.admin('select game_id from group_games where group_id = $1', [group.id])).toHaveLength(2);
  });

  it('can’t remove its members', async () => {
    const group = await createGroup(ana);
    await t.as(cy, 'delete from group_members where group_id = $1', [group.id]);
    expect(await t.admin('select * from group_members where group_id = $1', [group.id])).toHaveLength(1);
  });

  it('can’t read the invite code, even by filtering on the id', async () => {
    const group = await createGroup(ana);
    expect(await t.as(cy, 'select invite_code from groups where id = $1', [group.id])).toEqual([]);
  });

  it('can’t see the creator’s profile or posts', async () => {
    await createGroup(ana);
    await post(ana);
    expect(await t.as(cy, 'select * from profiles where id = $1', [ana])).toEqual([]);
    expect(await t.as(cy, 'select * from posts where member_id = $1', [ana])).toEqual([]);
  });
});

describe('the preview before joining', () => {
  it('shows only the name and size, and doesn’t make me a member', async () => {
    const group = await createGroup(ana);
    const [preview] = await t.as(cy, 'select * from group_preview($1)', [group.code]);
    expect(Object.keys(preview!).sort()).toEqual(['group_id', 'member_count', 'name']);
    expect(await t.as(cy, 'select * from groups')).toEqual([]);
    expect(await t.as(cy, 'select * from posts')).toEqual([]);
  });

  it('wrong codes in the preview count toward the guessing limit', async () => {
    const group = await createGroup(ana);
    for (let i = 0; i < 10; i++)
      await t.as(cy, `select * from group_preview('WRNG-CODE-${String(i).padStart(4, '0')}')`);
    await expect(t.as(cy, 'select * from group_preview($1)', [group.code])).rejects.toThrow(/Too many tries/);
  });

  it('one person’s wrong guesses don’t lock out someone else', async () => {
    const group = await createGroup(ana);
    for (let i = 0; i < 10; i++) await t.as(cy, `select join_group('WRNG-CODE-${String(i).padStart(4, '0')}')`);
    const [joined] = await t.as<{ id: string }>(ben, 'select join_group($1) as id', [group.code]);
    expect(joined!.id).toBe(group.id);
  });

  it('nobody can read or clear the guess log', async () => {
    await t.as(cy, `select join_group('WRNG-CODE-0000')`);
    await expect(t.as(cy, 'select * from private.join_attempts')).rejects.toThrow(/permission denied/);
    await expect(t.as(cy, 'delete from private.join_attempts')).rejects.toThrow(/permission denied/);
  });
});

describe('after leaving a group', () => {
  it('I no longer see its members, posts or invite code, and they no longer see mine', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await post(ana);
    await post(ben);
    await t.as(ben, 'delete from group_members where member_id = $1', [ben]);

    expect(await t.as(ben, 'select * from groups')).toEqual([]);
    expect(await t.as<{ member_id: string }>(ben, 'select member_id from posts')).toEqual([{ member_id: ben }]);
    expect(await t.as<{ id: string }>(ben, 'select id from profiles')).toEqual([{ id: ben }]);
    expect(await t.as<{ member_id: string }>(ana, 'select member_id from posts')).toEqual([{ member_id: ana }]);
  });

  it('I can join again with the code', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await t.as(ben, 'delete from group_members where member_id = $1', [ben]);
    await t.as(ben, 'select join_group($1)', [group.code]);
    expect(await t.as(ben, 'select id from groups')).toEqual([{ id: group.id }]);
  });
});

describe('two groups at once', () => {
  it('members of one group don’t see members of my other group', async () => {
    const lunch = await createGroup(ana, 'Lunch');
    const family = await createGroup(ana, 'Family');
    await t.as(ben, 'select join_group($1)', [lunch.code]);
    await t.as(cy, 'select join_group($1)', [family.code]);
    await post(cy);
    expect(await t.as<{ id: string }>(ben, 'select id from groups')).toEqual([{ id: lunch.id }]);
    expect(await t.as(ben, 'select * from profiles where id = $1', [cy])).toEqual([]);
    expect(await t.as(ben, 'select * from posts where member_id = $1', [cy])).toEqual([]);
    expect((await t.as(ana, 'select id from groups')).length).toBe(2);
  });
});

describe('server-side checks behind the app’s checks', () => {
  it('a group name made of spaces is refused when creating', async () => {
    await expect(t.as(ana, `select create_group('   ', '{}')`)).rejects.toThrow(/check/);
    await expect(t.as(ana, 'select create_group($1, $2)', ['x'.repeat(31), []])).rejects.toThrow(/check/);
  });

  it('more than 50 games is refused', async () => {
    const games = Array.from({ length: 51 }, () => 'wordle');
    await expect(t.as(ana, 'select create_group($1, $2)', ['X', games])).rejects.toThrow(/Too many games/);
  });

  // Bug: the checks are char_length(btrim(x)) between 1 and N, so padding with
  // spaces gets past the limit when writing to the table directly.
  it('display names can’t be padded past 20 characters with spaces', async () => {
    await expect(
      t.as(cy, 'update profiles set display_name = $2 where id = $1', [cy, 'Cy' + ' '.repeat(10_000)]),
    ).rejects.toThrow(/check/);
  });

  it('group names can’t be padded past 30 characters with spaces when renamed', async () => {
    const group = await createGroup(ana);
    await expect(
      t.as(ana, 'update groups set name = $2 where id = $1', [group.id, ' '.repeat(10_000) + 'Lunch']),
    ).rejects.toThrow(/check/);
  });

  // Bug: "revoke all on all functions in schema private from public" runs before
  // find_group_by_code() is created, so that one keeps the default execute grant.
  it.each([
    `select private.find_group_by_code('AAAA-AAAA-AAAA')`,
    'select private.new_invite_code()',
    `select private.normalize_invite_code('x')`,
  ])('signed-in people can’t call private helpers directly: %s', async (sql) => {
    await expect(t.as(cy, sql)).rejects.toThrow(/permission denied/);
  });
});
