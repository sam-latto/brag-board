// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // starts the group
let ben: string; // a member
let cy: string; // another member
let dee: string; // outsider

const today = () => new Date().toISOString().slice(0, 10);
const wordleToday = () => String(Math.round((Date.parse(today()) - Date.parse('2021-06-19')) / 86_400_000));

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

async function createGroup(owner: string) {
  const [row] = await t.as<{ id: string }>(owner, `select create_group('Lunch Crew', '{wordle}') as id`);
  return row!.id;
}

const codeOf = async (group: string) =>
  (await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [group]))[0]!.invite_code;

const join = (member: string, code: string) => t.as(member, 'select join_group($1) as id', [code]);
const remove = (by: string, group: string, member: string, newCode = false) =>
  t.as<{ code: string }>(by, 'select remove_member($1, $2, $3) as code', [group, member, newCode]);
const members = async (group: string) =>
  (await t.admin<{ member_id: string }>('select member_id from group_members where group_id = $1', [group]))
    .map((r) => r.member_id)
    .sort();

let group: string;
let code: string;

beforeEach(async () => {
  t = await createTestDb();
  [ana, ben, cy, dee] = await Promise.all([t.createUser(), t.createUser(), t.createUser(), t.createUser()]);
  await profile(ana, 'Ana');
  await profile(ben, 'Ben');
  await profile(cy, 'Cy');
  await profile(dee, 'Dee');
  group = await createGroup(ana);
  code = await codeOf(group);
  await join(ben, code);
  await join(cy, code);
}, 30_000);

describe('who can remove', () => {
  it('the starter can remove a member', async () => {
    const [row] = await remove(ana, group, ben);
    expect(row!.code).toBe(code);
    expect(await members(group)).toEqual([ana, cy].sort());
  });

  it('other members, outsiders and signed-out people can’t', async () => {
    await expect(remove(cy, group, ben)).rejects.toThrow(/Only the person who started/);
    await expect(remove(dee, group, ben)).rejects.toThrow(/Only the person who started/);
    await expect(t.as(null, 'select remove_member($1, $2)', [group, ben])).rejects.toThrow(/permission denied/);
    expect(await members(group)).toEqual([ana, ben, cy].sort());
  });

  it('nobody can remove the starter', async () => {
    await expect(remove(ana, group, ana)).rejects.toThrow(/can’t remove the person who started/);
    await expect(remove(ben, group, ana)).rejects.toThrow(/Only the person who started/);
    expect(await members(group)).toContain(ana);
  });

  it('a starter who has left can’t remove people', async () => {
    await t.as(ana, 'delete from group_members where group_id = $1 and member_id = $2', [group, ana]);
    await expect(remove(ana, group, ben)).rejects.toThrow(/Only the person who started/);
  });

  it('members can’t delete each other’s membership directly', async () => {
    await t.as(cy, 'delete from group_members where group_id = $1 and member_id = $2', [group, ben]);
    await t.as(ana, 'delete from group_members where group_id = $1 and member_id = $2', [group, ben]);
    expect(await members(group)).toContain(ben);
  });

  it('removing someone who isn’t in the group fails', async () => {
    await expect(remove(ana, group, dee)).rejects.toThrow(/not in this group/);
  });

  it('the removals table can’t be read or written directly', async () => {
    await expect(t.as(ana, 'select * from group_removals')).rejects.toThrow(/permission denied/);
    await expect(t.as(ben, 'delete from group_removals where member_id = $1', [ben])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('after being removed', () => {
  it('the removed person loses access to the group, its members and their posts', async () => {
    await t.as(cy, `insert into posts (game_id, puzzle_id, day, value, text) values ('wordle', $1, $2, 3, 'x')`, [
      wordleToday(),
      today(),
    ]);
    await remove(ana, group, ben);
    expect(await t.as(ben, 'select id from groups')).toEqual([]);
    expect(await t.as(ben, 'select * from group_members')).toEqual([]);
    expect(await t.as(ben, 'select * from group_games')).toEqual([]);
    expect(await t.as(ben, 'select id from profiles')).toEqual([{ id: ben }]);
    expect(await t.as(ben, 'select id from posts')).toEqual([]);
  });

  it('the group no longer sees the removed person’s posts, which they keep', async () => {
    await t.as(ben, `insert into posts (game_id, puzzle_id, day, value, text) values ('wordle', $1, $2, 3, 'x')`, [
      wordleToday(),
      today(),
    ]);
    await remove(ana, group, ben);
    expect(await t.as(cy, 'select id from posts where member_id = $1', [ben])).toEqual([]);
    expect(await t.as(ben, 'select id from posts where member_id = $1', [ben])).toHaveLength(1);
  });

  it('they can’t preview or rejoin with the code', async () => {
    await remove(ana, group, ben);
    await expect(t.as(ben, 'select * from group_preview($1)', [code])).rejects.toThrow(/You were removed/);
    await expect(join(ben, code)).rejects.toThrow(/You were removed/);
    expect(await members(group)).not.toContain(ben);
  });

  it('others can still join with the code', async () => {
    await remove(ana, group, ben);
    await join(dee, code);
    expect(await members(group)).toContain(dee);
  });

  it('let back in lets them rejoin, but doesn’t add them', async () => {
    await remove(ana, group, ben);
    await t.as(ana, 'select let_back_in($1, $2)', [group, ben]);
    expect(await members(group)).not.toContain(ben);
    await join(ben, code);
    expect(await members(group)).toContain(ben);
  });

  it('only the starter can let someone back in or see who was removed', async () => {
    await remove(ana, group, ben);
    await expect(t.as(cy, 'select let_back_in($1, $2)', [group, ben])).rejects.toThrow(/Only the person who started/);
    await expect(t.as(ben, 'select let_back_in($1, $2)', [group, ben])).rejects.toThrow(/Only the person who started/);
    await expect(t.as(cy, 'select * from removed_members($1)', [group])).rejects.toThrow(/Only the person who started/);
    expect(await t.as(ana, 'select member_id, display_name from removed_members($1)', [group])).toEqual([
      { member_id: ben, display_name: 'Ben' },
    ]);
  });

  it('a new invite code can be made while removing, and the old one stops working', async () => {
    const [row] = await remove(ana, group, ben, true);
    expect(row!.code).not.toBe(code);
    expect(await codeOf(group)).toBe(row!.code);
    expect(await join(dee, code)).toEqual([{ id: null }]);
    await join(dee, row!.code);
    expect(await members(group)).toContain(dee);
    expect(await members(group)).toContain(cy);
  });
});

// Gaps checked by the tester: storage, other groups, direct writes, other paths
// back in, function access and the "starter has left" case.
describe('remove-member security gaps', () => {
  const post = (member: string) =>
    t.as<{ id: string }>(
      member,
      `insert into posts (game_id, puzzle_id, day, value, text) values ('wordle', $1, $2, 3, 'x') returning id`,
      [wordleToday(), today()],
    );
  const upload = (member: string, name: string) =>
    t.as(member, `insert into storage.objects (bucket_id, name) values ('screenshots', $1)`, [name]);

  it('the removed person can’t see the group’s screenshots, and the group can’t see theirs', async () => {
    const [cyPost] = await post(cy);
    const [benPost] = await post(ben);
    await upload(cy, `${cy}/${cyPost!.id}.jpg`);
    await upload(ben, `${ben}/${benPost!.id}.jpg`);
    await remove(ana, group, ben);
    expect(await t.as(ben, 'select name from storage.objects')).toEqual([{ name: `${ben}/${benPost!.id}.jpg` }]);
    expect(await t.as(cy, 'select name from storage.objects')).toEqual([{ name: `${cy}/${cyPost!.id}.jpg` }]);
    expect(await t.as(ana, 'select name from storage.objects')).toEqual([{ name: `${cy}/${cyPost!.id}.jpg` }]);
  });

  it('someone who shares another group keeps seeing the removed person there', async () => {
    const [other] = await t.as<{ id: string }>(cy, `select create_group('Other', '{wordle}') as id`);
    await join(ben, await codeOf(other!.id));
    await post(ben);
    await remove(ana, group, ben);
    expect(await t.as(cy, 'select id from profiles where id = $1', [ben])).toHaveLength(1);
    expect(await t.as(cy, 'select id from posts where member_id = $1', [ben])).toHaveLength(1);
    // But not the starter, who only shared the group they were removed from.
    expect(await t.as(ana, 'select id from profiles where id = $1', [ben])).toEqual([]);
    expect(await t.as(ana, 'select id from posts where member_id = $1', [ben])).toEqual([]);
  });

  it('the removed person can’t write into the group any more', async () => {
    await remove(ana, group, ben);
    await expect(
      t.as(ben, 'insert into group_members (group_id, member_id) values ($1, $2)', [group, ben]),
    ).rejects.toThrow(/row-level security|permission denied/);
    await t.as(ben, `update groups set name = 'Hacked' where id = $1`, [group]);
    expect((await t.admin<{ name: string }>('select name from groups where id = $1', [group]))[0]!.name).toBe(
      'Lunch Crew',
    );
    await t.as(ben, 'delete from group_games where group_id = $1', [group]);
    expect(await t.admin('select game_id from group_games where group_id = $1', [group])).toHaveLength(1);
    expect(await members(group)).not.toContain(ben);
  });

  it('the removed person can’t rejoin with a new code either, until let back in', async () => {
    const [row] = await remove(ana, group, ben, true);
    await expect(join(ben, row!.code)).rejects.toThrow(/You were removed/);
    await expect(t.as(ben, 'select * from group_preview($1)', [row!.code])).rejects.toThrow(/You were removed/);
    await t.as(ana, 'select let_back_in($1, $2)', [group, ben]);
    expect(await join(ben, code)).toEqual([{ id: null }]);
    await join(ben, row!.code);
    expect(await members(group)).toContain(ben);
  });

  it('removing someone again after they were let back in and rejoined works', async () => {
    await remove(ana, group, ben);
    await t.as(ana, 'select let_back_in($1, $2)', [group, ben]);
    await join(ben, code);
    await remove(ana, group, ben);
    await expect(join(ben, code)).rejects.toThrow(/You were removed/);
    expect(await t.as(ana, 'select member_id from removed_members($1)', [group])).toEqual([{ member_id: ben }]);
  });

  it('the starter of another group can’t remove, let back in or list removed people here', async () => {
    await t.as(dee, `select create_group('Dee Group', '{wordle}')`);
    await join(dee, code);
    await remove(ana, group, cy);
    await expect(remove(dee, group, ben)).rejects.toThrow(/Only the person who started/);
    await expect(t.as(dee, 'select let_back_in($1, $2)', [group, cy])).rejects.toThrow(/Only the person who started/);
    await expect(t.as(dee, 'select * from removed_members($1)', [group])).rejects.toThrow(
      /Only the person who started/,
    );
  });

  it('removing someone from a different group than the one they’re in fails', async () => {
    const [other] = await t.as<{ id: string }>(ana, `select create_group('Ana Two', '{wordle}') as id`);
    await expect(remove(ana, other!.id, ben)).rejects.toThrow(/not in this group/);
    expect(await members(group)).toContain(ben);
    expect(await t.admin('select * from group_removals')).toEqual([]);
  });

  it('the removals table can’t be inserted into or updated directly', async () => {
    await expect(
      t.as(ana, 'insert into group_removals (group_id, member_id) values ($1, $2)', [group, cy]),
    ).rejects.toThrow(/permission denied/);
    await remove(ana, group, ben);
    await expect(t.as(ben, 'update group_removals set group_id = group_id')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from group_removals')).rejects.toThrow(/permission denied/);
  });

  it('signed-out callers can’t let back in or list removed people', async () => {
    await remove(ana, group, ben);
    await expect(t.as(null, 'select let_back_in($1, $2)', [group, ben])).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from removed_members($1)', [group])).rejects.toThrow(/permission denied/);
  });

  it('the private helpers can’t be called directly', async () => {
    await expect(t.as(ana, 'select private.require_group_starter($1)', [group])).rejects.toThrow(/permission denied/);
    await expect(t.as(ben, 'select private.refuse_if_removed($1)', [group])).rejects.toThrow(/permission denied/);
  });

  it('every security definer function pins its search_path', async () => {
    const loose = await t.admin<{ name: string }>(
      `select n.nspname || '.' || p.proname as name
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where p.prosecdef and n.nspname in ('public', 'private')
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(loose).toEqual([]);
  });

  describe('when the starter has left', () => {
    beforeEach(async () => {
      await remove(ana, group, ben);
      await t.as(ana, 'delete from group_members where group_id = $1 and member_id = $2', [group, ana]);
    });

    it('nobody can remove, let back in or list removed people', async () => {
      await expect(remove(ana, group, cy)).rejects.toThrow(/Only the person who started/);
      await expect(remove(cy, group, ana)).rejects.toThrow(/Only the person who started/);
      await expect(t.as(ana, 'select let_back_in($1, $2)', [group, ben])).rejects.toThrow(
        /Only the person who started/,
      );
      await expect(t.as(cy, 'select let_back_in($1, $2)', [group, ben])).rejects.toThrow(/Only the person who started/);
      await expect(t.as(ana, 'select * from removed_members($1)', [group])).rejects.toThrow(
        /Only the person who started/,
      );
      expect(await members(group)).toEqual([cy]);
    });

    it('the removed person stays locked out', async () => {
      await expect(join(ben, code)).rejects.toThrow(/You were removed/);
    });

    it('the group no longer shows the starter, and their name isn’t readable', async () => {
      expect(await t.as(cy, 'select member_id from group_members')).toEqual([{ member_id: cy }]);
      expect(await t.as(cy, 'select id from profiles where id = $1', [ana])).toEqual([]);
    });

    // Documents current behaviour: created_by never changes, so a starter who
    // leaves and rejoins with the code gets the power to remove people back.
    it('a starter who rejoins with the code can remove people again', async () => {
      await join(ana, code);
      await remove(ana, group, cy);
      expect(await members(group)).toEqual([ana]);
    });
  });

  it('the last other member being removed doesn’t delete the group', async () => {
    await remove(ana, group, ben);
    await remove(ana, group, cy);
    expect(await members(group)).toEqual([ana]);
    expect(await t.admin('select id from groups where id = $1', [group])).toHaveLength(1);
  });
});
