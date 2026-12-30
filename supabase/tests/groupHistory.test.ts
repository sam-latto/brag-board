// @vitest-environment node
// A group's history (20261227000000_group_history.sql, 20261229000000_average_scores.sql): who can see it, what
// counts, and that its places agree with the app's own (src/data/sampleHistory.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Finishes } from '../../src/data/history';
import { groupHistory } from '../../src/data/sampleHistory';
import type { Group, Post } from '../../src/data/types';
import { BUILTIN_GAMES } from '../../src/games/builtins';
import { addDays } from '../../src/lib/dates';
import { createTestDb, migrationSql, type TestDb } from './harness';

const TODAY = '2026-12-27';
const ago = (days: number) => addDays(TODAY, -days);
const GAMES = ['krillion', 'contexto'];

interface HistoryRow {
  finishes: (Omit<Finishes, 'gameId' | 'memberId' | 'scoreDays' | 'averageScore'> & {
    game_id: string;
    member_id: string;
    score_days: number;
    average_score: number | null;
  })[];
  records: { game_id: string; score_count: number; holders: Record<string, unknown>[] }[];
  first_days: Record<string, string>;
}

let t: TestDb;

async function newPerson(name: string) {
  const id = await t.createUser();
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

/** A group whose first person started it, all having joined this many days ago. */
async function newGroup(members: string[], joinedDaysAgo = 100, games = GAMES) {
  const [row] = await t.as<{ id: string }>(members[0]!, 'select create_group($1, $2) as id', ['Crew', games]);
  const id = row!.id;
  for (const m of members.slice(1)) await t.admin('insert into group_members values ($1, $2)', [id, m]);
  const joined = `${ago(joinedDaysAgo)}T12:00:00Z`;
  await t.admin('update group_members set joined_at = $2 where group_id = $1', [id, joined]);
  await t.admin('update group_games set added_at = $2 where group_id = $1', [id, joined]);
  return id;
}

/** Puts a post on any day, which only the database owner can. */
async function post(member: string, game: string, day: string, value: number | null) {
  await t.admin(
    `insert into posts (member_id, game_id, puzzle_id, day, value, failed, text) values ($1, $2, $3::text, $3::date, $4, $5, 'x')`,
    [member, game, day, value, value === null],
  );
}

const history = async (as: string | null, group: string) =>
  (await t.as<{ h: HistoryRow }>(as, 'select group_history($1, $2) as h', [group, TODAY]))[0]!.h;
const finishesOf = async (group: string, member: string, range = 'all') =>
  (await history(member, group)).finishes.find((f) => f.member_id === member && f.range === range);

beforeAll(async () => {
  t = await createTestDb();
  // The day and score checks are for real posting; these tests need old days.
  await t.admin('alter table posts disable trigger user');
}, 60_000);

describe('who can see it', () => {
  it('only members, and nobody signed out', async () => {
    const [ana, ben, eve] = [await newPerson('Ana'), await newPerson('Ben'), await newPerson('Eve')];
    const group = await newGroup([ana, ben]);
    const calls: [string, unknown[]][] = [
      ['select group_history($1, $2)', [group, TODAY]],
      ['select * from group_game_days($1, $2, $3)', [group, 'krillion', TODAY]],
      ['select * from group_day($1, $2)', [group, TODAY]],
    ];
    for (const [sql, params] of calls) {
      await expect(t.as(ben, sql, params)).resolves.toBeDefined();
      await expect(t.as(eve, sql, params)).rejects.toThrow(/Only members/);
      await expect(t.as(null, sql, params)).rejects.toThrow(/permission denied/);
    }
    await expect(t.as(ana, 'select * from private.group_posts($1)', [group])).rejects.toThrow(/permission denied/);
  });

  it('leaves out other groups’ members, and games the group doesn’t play', async () => {
    const [ana, ben, eve] = [await newPerson('Ana'), await newPerson('Ben'), await newPerson('Eve')];
    const group = await newGroup([ana, ben], 100, ['krillion']);
    await newGroup([ana, eve]);
    await post(ana, 'krillion', ago(3), 100);
    await post(eve, 'krillion', ago(3), 900);
    await post(ben, 'contexto', ago(3), 5);
    const seen = await history(ana, group);
    expect(seen.finishes.map((f) => f.member_id)).toEqual([ana, ana]); // one per range
    expect(seen.records.map((r) => r.game_id)).toEqual(['krillion']);
    const day = await t.as<{ member_id: string }>(ana, 'select * from group_day($1, $2)', [group, ago(3)]);
    expect(day.map((p) => p.member_id)).toEqual([ana]);
  });
});

describe('what counts', () => {
  it('leaves out solo days, days everyone failed, and today', async () => {
    const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
    const group = await newGroup([ana, ben]);
    await post(ana, 'contexto', ago(1), 5); // alone
    await post(ana, 'contexto', ago(2), null);
    await post(ben, 'contexto', ago(2), null); // both failed
    await post(ana, 'contexto', ago(3), 9);
    await post(ben, 'contexto', ago(3), null); // a fail is 2nd of two, but not a 2nd place
    await post(ana, 'contexto', TODAY, 2);
    await post(ben, 'contexto', TODAY, 1);
    expect(await finishesOf(group, ana)).toMatchObject({ days: 1, average: 1, firsts: 1 });
    expect(await finishesOf(group, ben)).toMatchObject({ days: 1, average: 2, firsts: 0, seconds: 0 });
  });

  it('averages every finished score, alone or not, leaving out fails and today', async () => {
    const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
    const group = await newGroup([ana, ben]);
    await post(ana, 'contexto', ago(1), 5); // alone
    await post(ana, 'contexto', ago(2), 8);
    await post(ben, 'contexto', ago(2), null);
    await post(ana, 'contexto', ago(40), 20);
    await post(ana, 'contexto', TODAY, 100);
    expect(await finishesOf(group, ana)).toMatchObject({ days: 1, score_days: 3, average_score: 11 });
    expect(await finishesOf(group, ana, 'recent')).toMatchObject({ score_days: 2, average_score: 6.5 });
    expect(await finishesOf(group, ben)).toMatchObject({ days: 1, score_days: 0, average_score: null });
  });

  it('averages decimal, negative and very large scores in a game someone added', async () => {
    const [ana, ben, cy] = [await newPerson('Ana'), await newPerson('Ben'), await newPerson('Cy')];
    const [game] = await t.admin<{ id: string }>(
      `insert into games (name, direction, kind, match_text, score_index, created_by)
       values ('Added', 'higher', 'custom', 'Added', 0, $1) returning id`,
      [ana],
    );
    const group = await newGroup([ana, ben, cy], 100, [game!.id]);
    for (const [i, value] of [0.25, 0.5, 1.75].entries()) await post(ana, game!.id, ago(i + 1), value);
    for (const [i, value] of [-10.5, 3, -4.25].entries()) await post(ben, game!.id, ago(i + 1), value);
    for (const day of [1, 2, 3]) await post(cy, game!.id, ago(day), 1_000_000_000);
    expect(await finishesOf(group, ana)).toMatchObject({ score_days: 3, average_score: 0.8 });
    expect(await finishesOf(group, ben)).toMatchObject({ score_days: 3, average_score: -3.9 });
    expect(await finishesOf(group, cy)).toMatchObject({ score_days: 3, average_score: 1_000_000_000, firsts: 3 });
  });

  it('starts 14 days before someone joined and before a game was added', async () => {
    const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
    const group = await newGroup([ana, ben]);
    await t.admin(`update group_members set joined_at = $2 where member_id = $1`, [ben, `${ago(10)}T12:00:00Z`]);
    await t.admin(`update group_games set added_at = $2 where group_id = $1 and game_id = 'contexto'`, [
      group,
      `${ago(5)}T12:00:00Z`,
    ]);
    for (const day of [19, 20, 24, 25]) {
      await post(ben, 'krillion', ago(day), 1000 + day);
      await post(ana, 'krillion', ago(day), 1);
      await post(ana, 'contexto', ago(day), 3);
    }
    expect(await finishesOf(group, ben)).toMatchObject({ days: 3 });
    const { records, first_days } = await history(ana, group);
    expect(records.find((r) => r.game_id === 'krillion')!.holders[0]!.value).toBe(1024);
    expect(first_days).toEqual({ krillion: ago(25), contexto: ago(19) });
  });

  it('a removed person’s scores go, and their record passes on', async () => {
    const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
    const group = await newGroup([ana, ben]);
    await post(ana, 'krillion', ago(2), 100);
    await post(ben, 'krillion', ago(2), 200);
    await t.as(ana, 'select remove_member($1, $2)', [group, ben]);
    const seen = await history(ana, group);
    expect(seen.records[0]!.holders.map((h) => h.member_id)).toEqual([ana]);
    expect(seen.finishes.every((f) => f.member_id === ana && f.days === 0)).toBe(true);
  });

  it('counts today for a record, and shares it, whoever got it first coming first', async () => {
    const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
    const group = await newGroup([ana, ben]);
    await post(ben, 'krillion', ago(4), 300);
    await post(ben, 'krillion', ago(2), 300);
    await post(ana, 'krillion', TODAY, 300);
    const [record] = (await history(ana, group)).records;
    expect(record!.score_count).toBe(3);
    expect(record!.holders.map((h) => [h.member_id, h.day])).toEqual([
      [ben, ago(4)],
      [ana, TODAY],
    ]);
  });
});

it('returns a game’s days 14 played days at a time', async () => {
  const [ana, ben] = [await newPerson('Ana'), await newPerson('Ben')];
  const group = await newGroup([ana, ben]);
  for (let i = 1; i <= 20; i++) await post(i % 2 ? ana : ben, 'krillion', ago(i * 2), i);
  await post(ana, 'contexto', ago(1), 3);
  const load = async (before: string) =>
    (
      await t.as<{ day: string }>(ana, 'select day::text from group_game_days($1, $2, $3)', [group, 'krillion', before])
    ).map((r) => r.day);
  const first = await load(TODAY);
  expect(first).toEqual(Array.from({ length: 14 }, (_, i) => ago(2 + i * 2)));
  expect(await load(first.at(-1)!)).toEqual(Array.from({ length: 6 }, (_, i) => ago(30 + i * 2)));
});

it('agrees with the app’s own places over many days', async () => {
  const people = [await newPerson('Ana'), await newPerson('Ben'), await newPerson('Cy'), await newPerson('Dee')];
  const group = await newGroup(people, 30);
  // Few different scores, so there are plenty of ties, fails and days hardly anyone played.
  let seed = 7;
  const random = (below: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % below;
  const posts: Post[] = [];
  for (let day = 0; day < 60; day++) {
    for (const memberId of people) {
      for (const gameId of GAMES) {
        const roll = Math.floor(random(700) / 100);
        if (roll < 2) continue;
        const value = gameId === 'contexto' && roll === 2 ? null : roll;
        await post(memberId, gameId, ago(day), value);
        const result = { gameId, puzzleId: ago(day), value, failed: value === null, display: { main: '' } };
        posts.push({ id: '', memberId, day: ago(day), postedAt: '', text: 'x', result });
      }
    }
  }
  const joinedAt = Object.fromEntries(people.map((id) => [id, `${ago(30)}T12:00:00Z`]));
  const appGroup: Group = { id: group, name: 'Crew', inviteCode: '', memberIds: people, gameIds: GAMES, joinedAt };
  const app = groupHistory(posts, appGroup, BUILTIN_GAMES, TODAY);
  const server = await history(people[0]!, group);

  const key = (f: Finishes) => `${f.range} ${f.gameId} ${f.memberId}`;
  const sorted = (all: Finishes[]) => [...all].sort((a, b) => key(a).localeCompare(key(b)));
  const serverFinishes = server.finishes.map(({ game_id, member_id, score_days, average_score, ...f }) => ({
    ...f,
    scoreDays: score_days,
    averageScore: average_score,
    gameId: game_id,
    memberId: member_id,
  }));
  expect(serverFinishes).toHaveLength(16);
  expect(sorted(serverFinishes)).toEqual(sorted(app.finishes));

  expect(server.first_days).toEqual(app.firstDays);
  const holders = (all: { memberId: unknown; day: unknown }[]) =>
    all.map((h) => `${String(h.memberId)} ${String(h.day)}`).sort();
  for (const record of app.records) {
    const fromServer = server.records.find((r) => r.game_id === record.gameId)!;
    expect(fromServer.score_count).toBe(record.scoreCount);
    expect(holders(fromServer.holders.map((h) => ({ memberId: h.member_id, day: h.day })))).toEqual(
      holders(record.holders.map((h) => ({ memberId: h.memberId, day: h.day }))),
    );
  }
}, 60_000);

it('gives games already in a group the day the group started', async () => {
  const file = '20261227000000_group_history.sql';
  const old = await createTestDb({ before: file });
  const ana = await old.createUser();
  await old.as(ana, `insert into profiles (id, display_name) values ($1, 'Ana')`, [ana]);
  await old.as(ana, `select create_group('Crew', '{wordle}')`);
  await old.admin(`update groups set created_at = '2026-11-01T12:00:00Z'`);
  await old.db.exec(migrationSql(file));
  const [row] = await old.admin<{ same: boolean }>(
    'select gg.added_at = g.created_at as same from group_games gg join groups g on g.id = gg.group_id',
  );
  expect(row!.same).toBe(true);
}, 60_000);
