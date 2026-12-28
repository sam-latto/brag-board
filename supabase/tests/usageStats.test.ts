// @vitest-environment node
// The owner's dashboard numbers: what's recorded, what's counted, and that
// nobody can read them without the key or tie a failure to a person.
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

const KEY = 'dashboard-key-for-tests';
const POSTING_KEY = 'bb_' + 'A'.repeat(32);
const TODAY = `(now() at time zone 'America/New_York')::date`;

let t: TestDb;

interface Stats {
  [name: string]: unknown;
  daily: { signups: number; active: number; posts: number; opens: number; failures: number }[];
}

/** Someone who joined this many days ago. */
async function person(joinedDaysAgo = 0) {
  const id = await t.createUser();
  await t.admin(
    `insert into public.profiles (id, display_name, created_at) values ($1, 'Secret Name', now() - $2 * interval '1 day')`,
    [id, joinedDaysAgo],
  );
  return id;
}

async function stats(days = 30): Promise<Stats> {
  const [row] = await t.as<{ s: Stats }>(null, 'select public.usage_stats($1, $2) as s', [KEY, days]);
  return row!.s;
}

const open = (id: string) => t.as(id, 'select public.record_open()');
const openedAgo = (id: string, daysAgo: number) =>
  t.admin(
    `insert into private.app_opens as o values ($1, ${TODAY} - $2::int)
     on conflict (member_id, day) do update set opens = o.opens + 1`,
    [id, daysAgo],
  );
const record = (id: string | null, event: string, route = '', platform = 'iphone', game: string | null = null) =>
  t.as(id, 'select public.record_event($1, $2, $3, $4, now())', [event, route, platform, game]);
const post = (id: string) =>
  t.as(
    id,
    `insert into public.posts (game_id, puzzle_id, day, value, text)
     values ('krillion', '295', (now() at time zone 'utc')::date, 295, 'secret pasted text')`,
  );
const counts = () => t.admin('select event, route, platform, game_id, total from private.event_counts');

beforeEach(async () => {
  t = await createTestDb();
  await t.admin('insert into private.stats_key (key_hash) values ($1)', [
    createHash('sha256').update(KEY).digest('hex'),
  ]);
}, 30_000);

describe('who can read the numbers', () => {
  it('needs the right key', async () => {
    const ana = await person();
    for (const caller of [null, ana]) {
      for (const key of ['wrong', '', null]) {
        await expect(t.as(caller, 'select public.usage_stats($1)', [key])).rejects.toThrow(
          /Wrong dashboard key|denied/,
        );
      }
    }
  });

  it('refuses everyone until a key is set', async () => {
    await t.admin('delete from private.stats_key');
    await expect(stats()).rejects.toThrow('Wrong dashboard key');
  });

  it('keeps the tables and inner functions closed', async () => {
    const ana = await person();
    for (const caller of [null, ana]) {
      for (const sql of [
        'select * from private.app_opens',
        'select * from private.event_counts',
        'select * from private.stats_key',
        `select private.count_event('posted', '', 'iphone', '', now())`,
      ]) {
        await expect(t.as(caller, sql)).rejects.toThrow(/permission denied/);
      }
    }
  });

  it('never includes names, accounts, groups or pasted text', async () => {
    const ana = await person();
    await t.as(ana, `select public.create_group('Secret Group', array['krillion'])`);
    await post(ana);
    await open(ana);
    await record(ana, 'post-failed', 'paste', 'iphone', 'krillion');
    const text = JSON.stringify(await stats());
    expect(text).not.toMatch(/secret/i);
    expect(text).not.toContain(ana);
  });
});

describe('recording', () => {
  it('counts every open for a person with a profile', async () => {
    const ana = await person();
    await open(ana);
    await open(ana);
    await open(await t.createUser()); // no profile yet
    expect((await stats()).daily.at(-1)).toMatchObject({ opens: 2, active: 1 });
    await expect(open(null as never)).rejects.toThrow(/permission denied/);
  });

  it('stops counting opens past a sensible number', async () => {
    const ana = await person();
    await t.admin(`insert into private.app_opens values ($1, ${TODAY}, 200)`, [ana]);
    await open(ana);
    expect((await stats()).daily.at(-1)).toMatchObject({ opens: 200 });
  });

  it('keeps one total a day for each person, with no times', async () => {
    const ana = await person();
    await open(ana);
    await open(ana);
    const rows = await t.admin('select * from private.app_opens');
    expect(rows).toEqual([{ member_id: ana, day: expect.any(Date), opens: 2 }]);
  });

  it('adds failures up without an account or a time', async () => {
    const [ana, ben] = [await person(), await person()];
    await record(ana, 'unreadable', 'paste');
    await record(ben, 'unreadable', 'paste');
    expect(await counts()).toEqual([
      { event: 'unreadable', route: 'paste', platform: 'iphone', game_id: '', total: 2 },
    ]);
    const columns = await t.admin<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'private' and table_name = 'event_counts' order by ordinal_position`,
    );
    expect(columns.map((c) => c.column_name)).toEqual(['day', 'event', 'route', 'platform', 'game_id', 'total']);
  });

  it('ignores made-up values, and doesn’t keep an unknown game', async () => {
    const ana = await person();
    await record(ana, 'made-up');
    await record(ana, 'crashed', 'made-up');
    await record(ana, 'crashed', '', 'made-up');
    await record(ana, 'posted', 'shortcut');
    expect(await counts()).toEqual([]);
    await record(ana, 'post-failed', 'paste', 'android', 'no such game');
    expect(await counts()).toMatchObject([{ event: 'post-failed', game_id: '' }]);
    await expect(record(null, 'crashed')).rejects.toThrow(/permission denied/);
  });

  it('files a late report under its own day, up to a week back', async () => {
    const ana = await person();
    const at = (when: string) => t.as(ana, `select public.record_event('crashed', '', 'iphone', null, ${when})`);
    await at(`now() - interval '2 days'`);
    await at(`now() - interval '90 days'`);
    await at(`now() + interval '90 days'`);
    const days = await t.admin<{ ago: number }>(`select ${TODAY} - day as ago from private.event_counts order by 1`);
    expect(days.map((d) => d.ago)).toEqual([0, 2, 7]);
  });

  it('counts Shortcut posts and failures, only with a real posting key', async () => {
    const ana = await person();
    await t.as(ana, 'select public.set_posting_key($1)', [POSTING_KEY]);
    const fail = (key: string, event = 'unreadable') =>
      t.as(null, 'select public.record_shortcut_failure($1, $2, null)', [key, event]);
    await fail('bb_' + 'B'.repeat(32));
    await fail(POSTING_KEY, 'posted');
    expect(await counts()).toEqual([]);
    await fail(POSTING_KEY);
    await t.as(
      null,
      `select public.post_with_key($1, 'krillion', '295', (now() at time zone 'utc')::date, 295, false, 'x')`,
      [POSTING_KEY],
    );
    const s = await stats();
    expect(s.routes).toEqual({ shortcut: 1 });
    expect(s.failures).toMatchObject([{ event: 'unreadable', route: 'shortcut', platform: 'iphone', total: 1 }]);
  });

  it('doesn’t count a post from the app as a Shortcut post', async () => {
    await post(await person());
    expect(await counts()).toEqual([]);
  });
});

describe('the numbers', () => {
  it('work with nobody signed up', async () => {
    const s = await stats();
    expect(s).toMatchObject({ users: 0, active_7: 0, groups: 0, games: [], failures: [], tracking_since: null });
    expect(s.daily).toHaveLength(1);
  });

  it('count users and active people over each period', async () => {
    const [ana, ben, cy] = [await person(40), await person(10), await person(0)];
    await openedAgo(ana, 9);
    await openedAgo(ben, 2);
    await openedAgo(ben, 2);
    await openedAgo(cy, 0);
    await post(cy);
    expect(await stats(7)).toMatchObject({
      users: 3,
      new_users: 1,
      active_today: 1,
      active_7: 2,
      active_7_before: 1,
      active_30: 3,
      opens_per_person: { average: 1.5, once: 1, twice: 1, three_to_five: 0, more: 0 },
      first_steps: { in_group: 0, posted: 1, posted_two_days: 0 },
      games: [{ name: 'Krillion', posts: 1, people: 1 }],
    });
    expect((await stats(7)).daily).toHaveLength(7);
    expect((await stats(365)).daily).toHaveLength(41); // from the first sign-up
  });

  it('count someone as back only once enough days have passed', async () => {
    const [back, gone] = [await person(10), await person(10)];
    await person(0); // too new to say
    await openedAgo(back, 2);
    await openedAgo(gone, 10);
    expect((await stats()).retention).toEqual([
      { after_days: 1, joined: 2, came_back: 1 },
      { after_days: 7, joined: 2, came_back: 1 },
      { after_days: 30, joined: 0, came_back: 0 },
    ]);
  });

  it('call a group active when two of its members were', async () => {
    const [ana, ben] = [await person(), await person()];
    const [group] = await t.as<{ id: string }>(ana, `select public.create_group('G', '{}') as id`);
    await t.admin('insert into public.group_members (group_id, member_id) values ($1, $2)', [group!.id, ben]);
    await open(ana);
    expect(await stats()).toMatchObject({ groups: 1, active_groups: 0 });
    await open(ben);
    expect(await stats()).toMatchObject({ groups: 1, active_groups: 1 });
  });
});
