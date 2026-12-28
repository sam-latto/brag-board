// @vitest-environment node
// The owner's dashboard numbers at the edges: days that start at midnight Eastern,
// hostile input, and counting that breaks without breaking the app.
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

const KEY = 'dashboard-key-for-tests';
const POSTING_KEY = 'bb_' + 'A'.repeat(32);
const MIDNIGHT = `(date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York')`;

let t: TestDb;

interface Stats {
  [name: string]: unknown;
  daily: { day: string; active: number; opens: number; failures: number }[];
}

async function person(createdAt = `now() - interval '10 days'`) {
  const id = await t.createUser();
  await t.admin(`insert into public.profiles (id, display_name, created_at) values ($1, 'Secret Name', ${createdAt})`, [
    id,
  ]);
  return id;
}

async function stats(days: number | null = 30): Promise<Stats> {
  const [row] = await t.as<{ s: Stats }>(null, 'select public.usage_stats($1, $2) as s', [KEY, days]);
  return row!.s;
}

beforeEach(async () => {
  t = await createTestDb();
  await t.admin('insert into private.stats_key (key_hash) values ($1)', [
    createHash('sha256').update(KEY).digest('hex'),
  ]);
}, 30_000);

describe('days', () => {
  it.each([
    ['2026-12-29T04:59:59Z', '2026-12-28'],
    ['2026-12-29T05:00:00Z', '2026-12-29'],
    ['2026-07-02T03:59:59Z', '2026-07-01'],
    ['2026-07-02T04:00:00Z', '2026-07-02'],
    // The 23-hour and 25-hour days, when the clocks change.
    ['2026-03-08T04:59:59Z', '2026-03-07'],
    ['2026-03-09T03:59:59Z', '2026-03-08'],
    ['2026-03-09T04:00:00Z', '2026-03-09'],
    ['2026-11-02T04:59:59Z', '2026-11-01'],
    ['2026-11-02T05:00:00Z', '2026-11-02'],
  ])('%s is %s in Eastern time', async (moment, day) => {
    const [row] = await t.admin<{ d: string }>('select private.stats_day($1::timestamptz)::text as d', [moment]);
    expect(row!.d).toBe(day);
  });

  it('put opens and late failures on either side of midnight on their own days', async () => {
    const ana = await person();
    await t.admin(
      `insert into private.app_opens values ($1, private.stats_day(${MIDNIGHT})), ($1, private.stats_day(${MIDNIGHT} - interval '1 second'))`,
      [ana],
    );
    await t.as(ana, `select public.record_event('crashed', '', 'iphone', null, ${MIDNIGHT} - interval '1 second')`);
    const { daily } = await stats();
    expect(daily.slice(-2)).toMatchObject([
      { opens: 1, active: 1, failures: 1 },
      { opens: 1, active: 1, failures: 0 },
    ]);
  });

  it('are the same whatever time zone the database is in', async () => {
    const ana = await person();
    await t.admin(`insert into private.app_opens values ($1, private.stats_day(${MIDNIGHT} - interval '1 second'))`, [
      ana,
    ]);
    const expected = await stats();
    for (const zone of ['Pacific/Auckland', 'Pacific/Honolulu']) {
      await t.admin(`set timezone to '${zone}'`);
      expect(await stats()).toEqual(expected);
    }
  });

  it('cover a sensible period, whatever is asked for', async () => {
    await person(`now() - interval '500 days'`);
    expect((await stats(0)).daily).toHaveLength(1);
    expect((await stats(-5)).daily).toHaveLength(1);
    expect((await stats(null)).daily).toHaveLength(30);
    expect((await stats(1_000_000)).daily).toHaveLength(365);
  });
});

describe('hostile input', () => {
  it('survives impossible times and long or hostile text, keeping none of it', async () => {
    const ana = await person();
    for (const when of [`'infinity'`, `'-infinity'`, 'null']) {
      await t.as(ana, `select public.record_event('crashed', '', 'iphone', null, ${when})`);
    }
    await t.as(ana, 'select public.record_event($1, $2, $3, $4, now())', [
      'post-failed',
      'paste',
      'iphone',
      '<script>secret</script>'.repeat(5000),
    ]);
    const rows = await t.admin('select * from private.event_counts');
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain('secret');
  });

  it('lets a signed-in person read nothing, even with the right key', async () => {
    const ana = await person();
    await expect(t.as(ana, 'select public.usage_stats($1)', [KEY])).rejects.toThrow(/permission denied/);
  });

  it('won’t let the app’s roles set the dashboard key', async () => {
    const ana = await person();
    for (const caller of [null, ana]) {
      await expect(t.as(caller, `update private.stats_key set key_hash = repeat('a', 64)`)).rejects.toThrow(
        /permission denied/,
      );
    }
  });
});

describe('when counting itself breaks', () => {
  it('a Shortcut post still saves', async () => {
    const ana = await person();
    await t.as(ana, 'select public.set_posting_key($1)', [POSTING_KEY]);
    // Stands in for any unexpected error while counting.
    await t.admin('drop table private.event_counts');
    const [row] = await t.as<{ outcome: string }>(
      null,
      `select public.post_with_key($1, 'krillion', '295', (now() at time zone 'utc')::date, 295, false, 'x') as outcome`,
      [POSTING_KEY],
    );
    expect(row!.outcome).toBe('posted-no-group');
    expect(await t.admin('select 1 from public.posts')).toHaveLength(1);
  });
});
