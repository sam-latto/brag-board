// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string; // creates the group
let ben: string; // joins it
let cy: string; // outsider

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
// The Wordle number for a day, so posts pass the server's puzzle-to-day check.
const wordleFor = (day: string) => String(Math.round((Date.parse(day) - Date.parse('2021-06-19')) / 86_400_000));

async function upload(member: string, name: string) {
  await t.as(member, `insert into storage.objects (bucket_id, name) values ('screenshots', $1)`, [name]);
}

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

async function createGroup(owner: string, name = 'Lunch Crew', games = ['wordle', 'nyt-mini']) {
  const [row] = await t.as<{ id: string }>(owner, 'select create_group($1, $2) as id', [name, games]);
  const [code] = await t.admin<{ invite_code: string }>('select invite_code from groups where id = $1', [row!.id]);
  return { id: row!.id, code: code!.invite_code };
}

async function post(
  member: string,
  gameId = 'wordle',
  puzzle: string | null = null,
  day = today(),
  value: number | null = 4,
): Promise<string> {
  const [row] = await t.as<{ id: string }>(
    member,
    `insert into posts (game_id, puzzle_id, day, value, failed, text) values ($1, $2, $3, $4, $5, 'shared text') returning id`,
    [gameId, puzzle ?? wordleFor(day), day, value, value === null],
  );
  return row!.id;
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

describe('signed out', () => {
  it('can read nothing and call nothing', async () => {
    await expect(t.as(null, 'select * from profiles')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from posts')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, `select create_group('x', '{}')`)).rejects.toThrow(/permission denied/);
    await expect(t.as(null, `select join_group('AAAA-AAAA-AAAA')`)).rejects.toThrow(/permission denied/);
  });
});

describe('groups', () => {
  it('creating a group makes me a member with the chosen games, in order', async () => {
    const group = await createGroup(ana, 'Lunch Crew', ['nyt-mini', 'wordle', 'not-a-game']);
    expect(await t.as(ana, 'select name from groups')).toEqual([{ name: 'Lunch Crew' }]);
    expect(await t.as(ana, 'select member_id from group_members')).toEqual([{ member_id: ana }]);
    expect(
      await t.as(ana, 'select game_id from group_games where group_id = $1 order by position', [group.id]),
    ).toEqual([{ game_id: 'nyt-mini' }, { game_id: 'wordle' }]);
  });

  it('invite codes look like XXXX-XXXX-XXXX and differ between groups', async () => {
    const a = await createGroup(ana);
    const b = await createGroup(ana);
    expect(a.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(a.code).not.toBe(b.code);
  });

  it('outsiders can’t see a group, its members or its games', async () => {
    await createGroup(ana);
    expect(await t.as(cy, 'select * from groups')).toEqual([]);
    expect(await t.as(cy, 'select * from group_members')).toEqual([]);
    expect(await t.as(cy, 'select * from group_games')).toEqual([]);
  });

  it('nobody can add members or groups directly, only through the functions', async () => {
    const group = await createGroup(ana);
    await expect(
      t.as(cy, 'insert into group_members (group_id, member_id) values ($1, $2)', [group.id, cy]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      t.as(ana, 'insert into group_members (group_id, member_id) values ($1, $2)', [group.id, cy]),
    ).rejects.toThrow(/row-level security/);
    await expect(t.as(cy, `insert into groups (name, invite_code) values ('x', 'y')`)).rejects.toThrow(
      /row-level security/,
    );
  });

  it('members can’t change the invite code', async () => {
    const group = await createGroup(ana);
    await expect(
      t.as(ana, `update groups set invite_code = 'AAAA-AAAA-AAAA' where id = $1`, [group.id]),
    ).rejects.toThrow(/permission denied/);
  });

  it('joining with the invite code, typed loosely, makes me a member', async () => {
    const group = await createGroup(ana);
    const loose = group.code.toLowerCase().replace(/-/g, ' ');
    const [preview] = await t.as(ben, 'select * from group_preview($1)', [loose]);
    expect(preview).toMatchObject({ group_id: group.id, name: 'Lunch Crew', member_count: 1 });
    const [joined] = await t.as<{ id: string }>(ben, 'select join_group($1) as id', [loose]);
    expect(joined!.id).toBe(group.id);
    expect(await t.as(ben, 'select display_name from profiles order by display_name')).toEqual([
      { display_name: 'Ana' },
      { display_name: 'Ben' },
    ]);
  });

  it('a wrong code finds nothing and shows nothing', async () => {
    await createGroup(ana);
    expect(await t.as(cy, `select * from group_preview('ZZZZ-ZZZZ-ZZZZ')`)).toEqual([]);
    expect(await t.as(cy, `select join_group('ZZZZ-ZZZZ-ZZZZ') as id`)).toEqual([{ id: null }]);
  });

  it('stops guessing after 10 wrong codes in an hour', async () => {
    const group = await createGroup(ana);
    for (let i = 0; i < 10; i++) await t.as(cy, `select join_group('WRNG-CODE-${String(i).padStart(4, '0')}')`);
    await expect(t.as(cy, 'select join_group($1)', [group.code])).rejects.toThrow(/Too many tries/);
  });

  it('members can leave, but can’t remove others', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await t.as(ben, 'delete from group_members where member_id = $1', [ana]);
    expect(await t.admin('select * from group_members where member_id = $1', [ana])).toHaveLength(1);
    await t.as(ben, 'delete from group_members where member_id = $1', [ben]);
    expect(await t.admin('select * from group_members where member_id = $1', [ben])).toHaveLength(0);
  });
});

describe('profiles', () => {
  it('I see myself and people I share a group with, nobody else', async () => {
    expect(await t.as(cy, 'select display_name from profiles')).toEqual([{ display_name: 'Cy' }]);
  });

  it('I can only create or edit my own profile', async () => {
    const someone = await t.createUser();
    await expect(t.as(cy, `insert into profiles (id, display_name) values ($1, 'Fake')`, [someone])).rejects.toThrow(
      /row-level security/,
    );
    await t.as(cy, `update profiles set display_name = 'Hacked' where id = $1`, [ana]);
    expect(await t.admin('select display_name from profiles where id = $1', [ana])).toEqual([{ display_name: 'Ana' }]);
  });

  it('display names must be 1 to 20 characters', async () => {
    await expect(t.as(cy, `update profiles set display_name = '   ' where id = $1`, [cy])).rejects.toThrow(/check/);
    await expect(t.as(cy, 'update profiles set display_name = $2 where id = $1', [cy, 'x'.repeat(21)])).rejects.toThrow(
      /check/,
    );
  });
});

describe('posts', () => {
  it('group members see each other’s posts; outsiders don’t', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await post(ana);
    expect(await t.as(ben, 'select member_id from posts')).toEqual([{ member_id: ana }]);
    expect(await t.as(cy, 'select * from posts')).toEqual([]);
  });

  it('I can’t post as someone else', async () => {
    await expect(
      t.as(
        cy,
        `insert into posts (member_id, game_id, puzzle_id, day, value, text) values ($1, 'krillion', '1', $2, 3, 'x')`,
        [ana, today()],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('one post per puzzle, and one per game per day', async () => {
    await post(ana);
    await expect(post(ana)).rejects.toThrow(/unique/);
    await post(ana, 'krillion', '295');
    await expect(post(ana, 'krillion', '295', daysAgo(1))).rejects.toThrow(/unique/);
    await expect(post(ana, 'krillion', '296')).rejects.toThrow(/unique/);
    await post(ben, 'krillion', '295'); // someone else may post the same puzzle
  });

  it('only today’s or yesterday’s puzzles', async () => {
    await post(ana, 'wordle', null, daysAgo(1));
    await expect(post(ana, 'nyt-mini', '2020-01-01', '2020-01-01')).rejects.toThrow(/Only today/);
  });

  it('a fail has no value and a finish has one', async () => {
    await post(ana, 'wordle', null, today(), null);
    await expect(
      t.as(
        ana,
        `insert into posts (game_id, puzzle_id, day, value, failed, text) values ('nyt-mini', 'x', $1, 30, true, 'x')`,
        [today()],
      ),
    ).rejects.toThrow(/check|can be failed/);
  });

  it('only scores the game can give, with each dated puzzle on its own day', async () => {
    await expect(post(ana, 'wordle', null, today(), 0)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'wordle', null, today(), 7)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'wordle', null, today(), 2.5)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'paintswirl', '21', today(), 301)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'farflung', '74', today(), -5)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'nyt-mini', today(), today(), 0)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'krillion', '295', today(), null)).rejects.toThrow(/can be failed/);
    await expect(post(ana, 'wordle', wordleFor(daysAgo(1)))).rejects.toThrow(/another day/);
    await expect(post(ana, 'nyt-mini', 'soon', today(), 30)).rejects.toThrow(/possible puzzle/);
    await expect(post(ana, 'contexto', daysAgo(1), today(), 24)).rejects.toThrow(/another day/);
    // Real results go through.
    await post(ana, 'wordle', null, today(), 6);
    await post(ana, 'nyt-mini', today(), today(), 34);
    await post(ana, 'contexto', today(), today(), null);
    await post(ana, 'paintswirl', '21', today(), 167);
  });

  it('Connections takes 0 to 3 mistakes or a fail, on the puzzle’s own day', async () => {
    const puzzleFor = (day: string) => String((Date.parse(day) - Date.parse('2023-06-11')) / 86_400_000);
    await expect(post(ana, 'connections', puzzleFor(today()), today(), 4)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'connections', puzzleFor(today()), today(), -1)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'connections', puzzleFor(today()), today(), 1.5)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'connections', 'soon', today(), 1)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'connections', puzzleFor(daysAgo(1)), today(), 1)).rejects.toThrow(/another day/);
    await post(ana, 'connections', puzzleFor(today()), today(), 0);
    await post(ben, 'connections', puzzleFor(today()), today(), null);
  });

  it('Strands takes a whole number of hints, on the puzzle’s own day, and can’t be failed', async () => {
    const puzzleFor = (day: string) => String((Date.parse(day) - Date.parse('2024-03-03')) / 86_400_000);
    await expect(post(ana, 'strands', puzzleFor(today()), today(), -1)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'strands', puzzleFor(today()), today(), 51)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'strands', puzzleFor(today()), today(), null)).rejects.toThrow(/can be failed/);
    await expect(post(ana, 'strands', puzzleFor(daysAgo(1)), today(), 1)).rejects.toThrow(/another day/);
    await post(ana, 'strands', puzzleFor(today()), today(), 0);
  });

  it('Jinxed takes a whole score up to a million, and can’t be failed', async () => {
    await expect(post(ana, 'jinxed', '57', today(), -1)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'jinxed', '57', today(), 1_000_001)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'jinxed', '57', today(), null)).rejects.toThrow(/can be failed/);
    await post(ana, 'jinxed', '57', today(), 32_000);
  });

  it('Karman takes a climb of 0 to 140 km, and can’t be failed', async () => {
    await expect(post(ana, 'karman', '78', today(), -1)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'karman', '78', today(), 141)).rejects.toThrow(/possible score/);
    await expect(post(ana, 'karman', '78', today(), null)).rejects.toThrow(/can be failed/);
    await post(ana, 'karman', '78', today(), 25);
  });

  it('posts can’t be deleted, so a bad result can’t be posted again', async () => {
    await post(ana, 'wordle', null, today(), 6);
    await t.as(ana, 'delete from posts');
    expect(await t.admin('select value from posts')).toEqual([{ value: '6' }]);
  });

  it('after posting, I can only change the screenshot, and only to my own folder', async () => {
    await post(ana);
    await expect(t.as(ana, 'update posts set value = 1')).rejects.toThrow(/permission denied/);
    await t.as(ana, 'update posts set screenshot_path = $1', [`${ana}/shot.jpg`]);
    await expect(t.as(ana, 'update posts set screenshot_path = $1', [`${ben}/shot.jpg`])).rejects.toThrow(
      /row-level security/,
    );
  });

  it('others can’t change or delete my posts', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await post(ana);
    await t.as(ben, 'update posts set screenshot_path = $1', [`${ben}/x.jpg`]);
    await t.as(ben, 'delete from posts');
    expect(await t.admin('select screenshot_path from posts')).toEqual([{ screenshot_path: null }]);
  });
});

describe('games library', () => {
  it('everyone signed in can read it, including the built-in games', async () => {
    const rows = await t.as<{ id: string }>(cy, `select id from games where kind = 'builtin' order by id`);
    expect(rows.map((r) => r.id)).toEqual([
      'closest2thepin',
      'connections',
      'contexto',
      'farflung',
      'jinxed',
      'karman',
      'krillion',
      'nyt-mini',
      'paintswirl',
      'strands',
      'wordle',
    ]);
  });

  it('nobody can add games yet (the app doesn’t), so the shared library can’t be flooded', async () => {
    await expect(
      t.as(
        cy,
        `insert into games (name, direction, kind, match_text, score_index, created_by) values ('Quordle', 'lower', 'custom', 'Quordle #', 1, $1)`,
        [cy],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      t.as(cy, `insert into games (name, direction, kind, created_by) values ('Fake', 'lower', 'builtin', $1)`, [cy]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      t.as(
        cy,
        `insert into games (name, direction, kind, match_text, score_index, created_by) values ('X', 'lower', 'custom', 'X #', 0, $1)`,
        [ana],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('hides who added a game', async () => {
    await expect(t.as(cy, 'select created_by from games')).rejects.toThrow(/permission denied/);
    expect(await t.as(cy, `select name from games where id = 'wordle'`)).toEqual([{ name: 'Wordle' }]);
  });

  it('limits groups per person to 20 and games per group to 50', async () => {
    const groups = [];
    for (let i = 0; i < 20; i++) groups.push(await createGroup(ana, `G${i}`, []));
    await expect(createGroup(ana, 'One too many', [])).rejects.toThrow(/up to 20 groups/);
    await expect(t.as(ben, 'select join_group($1)', [groups[0]!.code])).resolves.toBeDefined();

    const library = await t.admin<{ id: string }>('select id from games');
    const extra = Array.from({ length: 50 - library.length }, (_, i) => `extra-${i}`);
    for (const id of extra) {
      await t.admin(`insert into games (id, name, direction, kind) values ($1, $1, 'lower', 'builtin')`, [id]);
    }
    const all = [...library.map((g) => g.id), ...extra];
    const g = groups[0]!.id;
    for (const id of all) await t.as(ana, 'select add_group_games($1, $2)', [g, [id]]);
    await t.admin(`insert into games (id, name, direction, kind) values ('one-more', 'One more', 'lower', 'builtin')`);
    await expect(t.as(ana, `select add_group_games($1, array['one-more'])`, [g])).rejects.toThrow(/up to 50 games/);
  });

  it('games can’t be changed or deleted', async () => {
    await t.as(cy, `update games set name = 'Hacked' where id = 'wordle'`);
    await t.as(cy, `delete from games where id = 'wordle'`);
    expect(await t.admin(`select name from games where id = 'wordle'`)).toEqual([{ name: 'Wordle' }]);
  });
});

describe('screenshot storage', () => {
  it('the bucket is private, JPEG only, 10 MB', async () => {
    expect(await t.admin(`select public, file_size_limit, allowed_mime_types from storage.buckets`)).toEqual([
      { public: false, file_size_limit: 10485760, allowed_mime_types: ['image/jpeg'] },
    ]);
  });

  it('I upload only into my own folder, as one of my own posts', async () => {
    const mine = await post(ana);
    const bens = await post(ben);
    await upload(ana, `${ana}/${mine}.jpg`);
    for (const name of [`${ben}/${mine}.jpg`, `${ben}/${bens}.jpg`, `${ana}/${bens}.jpg`, `${ana}/other.jpg`]) {
      await expect(upload(ana, name)).rejects.toThrow(/row-level security/);
    }
  });

  it('I can replace my own screenshot, but not someone else’s', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    const name = `${ana}/${await post(ana)}.jpg`;
    await upload(ana, name);
    await t.as(ana, `update storage.objects set metadata = '{"v":2}' where name = $1`, [name]);
    await t.as(ben, `update storage.objects set metadata = '{"v":3}' where name = $1`, [name]);
    expect(await t.admin('select metadata from storage.objects')).toEqual([{ metadata: { v: 2 } }]);
  });

  it('group members can see my screenshots; outsiders can’t', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await upload(ana, `${ana}/${await post(ana)}.jpg`);
    expect(await t.as(ben, 'select name from storage.objects')).toHaveLength(1);
    expect(await t.as(cy, 'select name from storage.objects')).toHaveLength(0);
  });

  it('others can’t delete my screenshots', async () => {
    const group = await createGroup(ana);
    await t.as(ben, 'select join_group($1)', [group.code]);
    await upload(ana, `${ana}/${await post(ana)}.jpg`);
    await t.as(ben, 'delete from storage.objects');
    expect(await t.admin('select name from storage.objects')).toHaveLength(1);
  });
});
