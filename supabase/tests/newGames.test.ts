// @vitest-environment node
// Connections, Strands, Jinxed and Karman from the shared text to the database:
// /api/share posts them with a key, and the database takes every score the app's
// readers can give for a result the games could really share.
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseShare } from '../../src/games/parseShare';
import type { ParsedResult } from '../../src/games/types';
import { replyToShare, type Rpc } from '../../src/server/share';
import { createTestDb, type TestDb } from './harness';

const KEY = 'bb_' + 'A'.repeat(32);
const DAY_MS = 86_400_000;
const NOW = new Date();
const TODAY = NOW.toISOString().slice(0, 10);
const daysSince = (day: string) => Math.round((Date.parse(TODAY) - Date.parse(day)) / DAY_MS);
const CONNECTIONS = daysSince('2023-06-11');
const STRANDS = daysSince('2024-03-03');

let t: TestDb;
let ana: string;

beforeAll(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  await t.as(ana, 'insert into profiles (id, display_name) values ($1, $2)', [ana, 'Ana']);
  await t.as(ana, 'select set_posting_key($1)', [KEY]);
  await t.as(ana, `select create_group('Crew', array['connections', 'strands', 'jinxed', 'karman'])`);
}, 30_000);

beforeEach(async () => {
  await t.admin('delete from posts');
  await t.admin('delete from private.posting_key_uses');
});

const fixture = (name: string) => readFileSync(`fixtures/shares/${name}.txt`, 'utf8').trim();

describe('/api/share into the real database functions', () => {
  /** What vercelShare.ts does over HTTP: calls the function signed out, with named arguments. */
  const rpc: Rpc = async (fn, args) => {
    const names = Object.keys(args);
    const call = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as data`;
    try {
      const [row] = await t.as<{ data: unknown }>(null, call, Object.values(args));
      return { data: row!.data, error: null };
    } catch (e) {
      return { data: null, error: (e as Error).message };
    }
  };
  const share = (text: string) => replyToShare({ key: KEY, text, date: TODAY }, rpc, NOW);
  const todays = (name: string) => fixture(name).replace('#1291', `#${CONNECTIONS}`).replace('#1025', `#${STRANDS}`);

  it.each([
    ['connections-1-mistake', 'Connections', '1', { game_id: 'connections', value: 1, failed: false }],
    ['strands-no-hints', 'Strands', '0', { game_id: 'strands', value: 0, failed: false }],
    ['jinxed-32000', 'Jinxed', '32,000', { game_id: 'jinxed', value: 32000, failed: false }],
    ['karman-16-mi', 'Karman', '16 mi', { game_id: 'karman', value: 25, failed: false }],
  ])('posts %s, once', async (file, name, shown, stored) => {
    expect(await share(todays(file))).toBe(`Posted ${name} ${shown} ✓`);
    expect(await share(todays(file))).toBe(`You already posted ${name} today. One score per game per day.`);
    const rows = await t.admin<{ value: string }>('select member_id, game_id, value, failed, text from posts');
    expect(rows.map((r) => ({ ...r, value: Number(r.value) }))).toEqual([
      { member_id: ana, ...stored, text: todays(file) },
    ]);
  });

  it('posts a failed Connections as X', async () => {
    const text = `Connections\nPuzzle #${CONNECTIONS}\n${'🟨🟪🟪🟪\n'.repeat(4)}`;
    expect(await share(text)).toBe('Posted Connections X ✓');
    expect(await t.admin('select value, failed from posts')).toEqual([{ value: null, failed: true }]);
  });

  it.each([
    ['Connections', `Connections\nPuzzle #${CONNECTIONS - 5}\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪`],
    ['Strands', `Strands #${STRANDS - 5}\n“x”\n🔵🟡🔵`],
  ])('refuses an older %s', async (name, text) => {
    expect(await share(text)).toMatch(new RegExp(`older ${name}`));
    expect(await t.admin('select 1 from posts')).toEqual([]);
  });

  it.each([
    ['Jinxed', `Jinxed Daily Brew #57: ${'9'.repeat(1900)} points`],
    ['Jinxed', 'Jinxed Daily Brew #57: 1,000,001 points'],
    ['Karman', 'KÁRMÁN #78 · 999 km 🚀'],
    ['Strands', `Strands #${STRANDS}\n“x”\n🟡🔵\n${'💡💡💡💡\n'.repeat(20)}`],
  ])('refuses an impossible %s in plain words', async (name, text) => {
    expect(await share(text)).toBe(`That doesn’t look like a real ${name} score, so it wasn’t posted.`);
    expect(await t.admin('select 1 from posts')).toEqual([]);
  });
});

describe('the database takes what the readers give', () => {
  async function expectAccepted(texts: string[]) {
    const results = new Map<string, ParsedResult>();
    for (const text of texts) {
      const outcome = parseShare(text);
      if (!outcome.ok) throw new Error(`not read: ${text}`);
      results.set(String(outcome.result.value), outcome.result);
    }
    const refused: string[] = [];
    for (const r of results.values()) {
      await t
        .as(ana, `insert into posts (game_id, puzzle_id, day, value, failed, text) values ($1, $2, $3, $4, $5, 'x')`, [
          r.gameId,
          r.puzzleId,
          TODAY,
          r.value,
          r.failed,
        ])
        .catch((e: Error) => refused.push(`${r.gameId} ${r.value}: ${e.message}`));
      await t.admin('delete from posts');
    }
    expect(refused).toEqual([]);
    return [...results.values()].map((r) => r.value);
  }

  it('Connections: every solve and fail', async () => {
    const groups = ['🟨🟨🟨🟨', '🟩🟩🟩🟩', '🟦🟦🟦🟦', '🟪🟪🟪🟪'];
    const share = (misses: number, found: number) =>
      [`Connections\nPuzzle #${CONNECTIONS}`, ...Array(misses).fill('🟨🟪🟪🟪'), ...groups.slice(0, found)].join('\n');
    const values = await expectAccepted([
      ...[0, 1, 2, 3].map((n) => share(n, 4)),
      ...[0, 1, 2].map((n) => share(4, n)),
    ]);
    expect(values).toEqual([0, 1, 2, 3, null]);
  });

  it('Strands: 0 to 30 hints', async () => {
    const marks = (hints: number) => ['🟡', ...Array<string>(8).fill('🔵'), ...Array<string>(hints).fill('💡')];
    const rows = (all: string[]) =>
      Array.from({ length: Math.ceil(all.length / 4) }, (_, i) => all.slice(i * 4, i * 4 + 4).join(''));
    const texts = Array.from({ length: 31 }, (_, n) => `Strands #${STRANDS}\n“x”\n${rows(marks(n)).join('\n')}`);
    expect(await expectAccepted(texts)).toHaveLength(31);
  });

  it('Jinxed: none to a million points', async () => {
    const scores = ['0', '1', '950', '32,000', '100,000', '999,999', '1,000,000'];
    expect(await expectAccepted(scores.map((s) => `Jinxed Daily Brew #57: ${s} points`))).toHaveLength(7);
  });

  it('Karman: every height a flight can reach, in km and miles, and miles after a clue', async () => {
    let heights = new Set([0]);
    for (let guess = 0; guess < 7; guess++)
      heights = new Set([...heights].flatMap((h) => [0, 2, 5, 10, 15, 20].map((climb) => h + climb)));
    expect(Math.max(...heights)).toBe(140);
    const share = (height: string) => `KÁRMÁN #78 · ${height} 🚀\nStratosphere · 2/7 hits`;
    await expectAccepted([...heights].map((h) => share(`${h} km`)));
    await expectAccepted([...heights].map((h) => share(`${h / 2} km`)));
    const inMiles = await expectAccepted(Array.from({ length: 88 }, (_, mi) => share(`${mi} mi`)));
    expect(Math.max(...inMiles.map(Number))).toBe(140);
  });
});
