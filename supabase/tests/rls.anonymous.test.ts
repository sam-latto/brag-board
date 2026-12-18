// @vitest-environment node
// Name-only sign-up: anyone can get an anonymous Supabase account (the
// "authenticated" role) without an email. These tests check what such an
// account can and can't do, especially before it has saved a profile, and that
// a group disappears with its invite code when the last member leaves.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // has a profile and a group
let anon: string; // a fresh anonymous account with no profile yet

const today = () => new Date().toISOString().slice(0, 10);
const wordleFor = (day: string) => String(Math.round((Date.parse(day) - Date.parse('2021-06-19')) / 86_400_000));

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

async function createGroup(owner: string, name = 'Lunch Crew', games = ['wordle', 'nyt-mini']) {
  const [row] = await t.as<{ id: string }>(owner, 'select create_group($1, $2) as id', [name, games]);
  const [code] = await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [row!.id]);
  return { id: row!.id, code: code!.invite_code };
}

beforeEach(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  anon = await t.createUser();
  await profile(ana, 'Ana');
}, 30_000);

describe('an anonymous account before it saves a name', () => {
  it('sees no groups, members, group games or posts', async () => {
    const group = await createGroup(ana);
    await t.as(
      ana,
      `insert into posts (game_id, puzzle_id, day, value, failed, text) values ('wordle', $1, $2, 3, false, 'x')`,
      [wordleFor(today()), today()],
    );
    expect(await t.as(anon, 'select * from groups')).toEqual([]);
    expect(await t.as(anon, 'select * from group_members')).toEqual([]);
    expect(await t.as(anon, 'select * from group_games where group_id = $1', [group.id])).toEqual([]);
    expect(await t.as(anon, 'select * from posts')).toEqual([]);
    expect(await t.as(anon, 'select * from profiles')).toEqual([]);
  });

  it('can’t create a group', async () => {
    await expect(t.as(anon, `select create_group('Spam', '{wordle}')`)).rejects.toThrow(/foreign key/);
    expect(await t.admin('select * from groups')).toEqual([]);
  });

  it('can’t join a group, even with the right code', async () => {
    const group = await createGroup(ana);
    await expect(t.as(anon, 'select join_group($1)', [group.code])).rejects.toThrow(/foreign key/);
    expect(await t.admin('select member_id from group_members where group_id = $1', [group.id])).toEqual([
      { member_id: ana },
    ]);
  });

  it('can’t add a custom game to the shared library', async () => {
    await expect(
      t.as(
        anon,
        `insert into games (name, direction, kind, match_text, score_index, created_by) values ('Spam', 'lower', 'custom', 'Spam #', 1, $1)`,
        [anon],
      ),
    ).rejects.toThrow(/row-level security/); // Nobody can add games yet (spam limits migration).
    await expect(
      t.as(
        anon,
        `insert into games (name, direction, kind, match_text, score_index) values ('Spam', 'lower', 'custom', 'Spam #', 1)`,
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('can’t post a score', async () => {
    await expect(
      t.as(
        anon,
        `insert into posts (game_id, puzzle_id, day, value, failed, text) values ('wordle', $1, $2, 3, false, 'x')`,
        [wordleFor(today()), today()],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it('can’t make a profile for someone else, or take over an existing one', async () => {
    await expect(
      t.as(anon, `insert into profiles (id, display_name) values ($1, 'Hijack')`, [crypto.randomUUID()]),
    ).rejects.toThrow(/row-level security/);
    await expect(t.as(anon, `insert into profiles (id, display_name) values ($1, 'Hijack')`, [ana])).rejects.toThrow(
      /row-level security/,
    );
    await t.as(anon, `update profiles set display_name = 'Hijack' where id = $1`, [ana]);
    expect(await t.admin('select display_name from profiles where id = $1', [ana])).toEqual([{ display_name: 'Ana' }]);
  });

  it('can’t upload a screenshot', async () => {
    await expect(
      t.as(anon, `insert into storage.objects (bucket_id, name) values ('screenshots', $1)`, [`${anon}/x.jpg`]),
    ).rejects.toThrow(/row-level security/);
  });

  it('can save its own name once, and then works like any other account', async () => {
    await profile(anon, 'Newbie');
    await expect(profile(anon, 'Again')).rejects.toThrow(/duplicate key/);
    const group = await createGroup(ana);
    await t.as(anon, 'select join_group($1)', [group.code]);
    expect(await t.as<{ id: string }>(anon, 'select id from groups')).toEqual([{ id: group.id }]);
  });
});

describe('when the last member leaves', () => {
  it('the group, its game list and its invite code go with it', async () => {
    const group = await createGroup(ana);
    await t.as(ana, 'delete from group_members where member_id = $1 and group_id = $2', [ana, group.id]);

    expect(await t.admin('select * from groups where id = $1', [group.id])).toEqual([]);
    expect(await t.admin('select * from group_games where group_id = $1', [group.id])).toEqual([]);

    await profile(anon, 'Late');
    expect(await t.as(anon, 'select * from group_preview($1)', [group.code])).toEqual([]);
    const [joined] = await t.as<{ id: string | null }>(anon, 'select join_group($1) as id', [group.code]);
    expect(joined!.id).toBeNull();
    // The dead code counts as a wrong guess.
    expect(
      await t.admin<{ n: number }>('select count(*)::int as n from private.join_attempts where member_id = $1', [anon]),
    ).toEqual([{ n: 2 }]);
  });

  it('the group stays while anyone is still in it', async () => {
    const group = await createGroup(ana);
    await profile(anon, 'Ben');
    await t.as(anon, 'select join_group($1)', [group.code]);
    await t.as(ana, 'delete from group_members where member_id = $1', [ana]);

    expect(await t.as<{ id: string }>(anon, 'select id from groups')).toEqual([{ id: group.id }]);
    const [found] = await t.as<{ group_id: string }>(anon, 'select group_id from group_preview($1)', [group.code]);
    expect(found!.group_id).toBe(group.id);
  });

  it('posts by the members stay, since they belong to people, not groups', async () => {
    const group = await createGroup(ana);
    await t.as(
      ana,
      `insert into posts (game_id, puzzle_id, day, value, failed, text) values ('wordle', $1, $2, 3, false, 'x')`,
      [wordleFor(today()), today()],
    );
    await t.as(ana, 'delete from group_members where group_id = $1', [group.id]);
    expect(await t.as<{ member_id: string }>(ana, 'select member_id from posts')).toEqual([{ member_id: ana }]);
  });

  it('nobody can call the trigger function directly', async () => {
    await expect(t.as(ana, 'select private.delete_empty_group()')).rejects.toThrow(/permission denied|trigger/);
  });
});
