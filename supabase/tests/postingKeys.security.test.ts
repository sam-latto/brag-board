// @vitest-environment node
// Security checks for posting keys and the functions /api/share calls signed out.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string;
let ben: string;

const ANA_KEY = 'bb_' + 'A'.repeat(28) + '7QXM';
const BEN_KEY = 'bb_' + 'B'.repeat(32);
const today = () => new Date().toISOString().slice(0, 10);
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const wordleFor = (day: string) => String(Math.round((Date.parse(day) - Date.parse('2021-06-19')) / 86_400_000));

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

async function postWithKey(
  key: string | null,
  opts: { game?: string; puzzle?: string; day?: string; value?: number | null; text?: string; as?: string | null } = {},
) {
  const day = opts.day ?? today();
  const value = opts.value === undefined ? 3 : opts.value;
  const [row] = await t.as<{ status: string }>(
    opts.as ?? null,
    `select post_with_key($1, $2, $3, $4, $5, $6, $7) as status`,
    [key, opts.game ?? 'wordle', opts.puzzle ?? wordleFor(day), day, value, value === null, opts.text ?? 'Wordle 3/6'],
  );
  return row!.status;
}

beforeEach(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  ben = await t.createUser();
  await profile(ana, 'Ana');
  await profile(ben, 'Ben');
  await t.as(ana, 'select set_posting_key($1)', [ANA_KEY]);
}, 30_000);

describe('function access', () => {
  it('signed out, only functions that need a posting key or the dashboard key can be called', async () => {
    const rows = await t.admin<{ name: string }>(`
      select n.nspname || '.' || p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')
      order by 1`);
    expect(rows.map((r) => r.name)).toEqual([
      'public.check_posting_key',
      'public.post_with_key',
      'public.record_shortcut_failure',
      'public.usage_stats',
    ]);
  });

  it('no posting-key helper in private can be called by anyone signed in', async () => {
    const rows = await t.admin<{ name: string }>(`
      select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute')
      order by 1`);
    expect(rows.map((r) => r.name)).toEqual(['is_group_member', 'shares_group']);
  });

  it('signed out can’t call the app’s functions', async () => {
    for (const sql of [
      `select create_group('x', array['wordle'])`,
      `select join_group('ABCD-EFGH')`,
      `select group_preview('ABCD-EFGH')`,
      `select set_posting_key('${BEN_KEY}')`,
      `select * from my_posting_key()`,
    ]) {
      await expect(t.as(null, sql)).rejects.toThrow(/permission denied/);
    }
  });

  it('signed in can’t call the private key helpers', async () => {
    for (const sql of [
      `select private.use_posting_key('${ANA_KEY}')`,
      `select private.hash_posting_key('${ANA_KEY}')`,
      `select private.is_posting_key('${ANA_KEY}')`,
    ]) {
      await expect(t.as(ben, sql)).rejects.toThrow(/permission denied/);
    }
  });
});

describe('keys stay with their owner', () => {
  it('setting a key only ever changes your own', async () => {
    await t.as(ben, 'select set_posting_key($1)', [BEN_KEY]);
    expect(await postWithKey(ANA_KEY)).toBe('posted-no-group');
    const [post] = await t.admin<{ member_id: string }>('select member_id from posts');
    expect(post!.member_id).toBe(ana);
    expect(await t.admin('select member_id from private.posting_keys order by member_id')).toHaveLength(2);
  });

  it('my_posting_key returns no hash or key', async () => {
    const [row] = await t.as<Record<string, unknown>>(ana, 'select * from my_posting_key()');
    expect(Object.keys(row!).sort()).toEqual(['created_at', 'last4', 'last_used_at']);
  });

  it('refuses keys that only look right', async () => {
    for (const bad of [`${ANA_KEY}\n`, ` ${ANA_KEY}`, `${ANA_KEY}x`, ANA_KEY.toLowerCase().replace('bb_', 'BB_'), '']) {
      expect(await postWithKey(bad)).toBe('bad-key');
    }
    expect(await postWithKey(null)).toBe('bad-key');
    const [row] = await t.as<{ name: string | null }>(null, 'select check_posting_key(null) as name');
    expect(row!.name).toBeNull();
    expect(await t.admin('select * from posts')).toEqual([]);
  });

  it('wrong keys don’t use up the owner’s 20 a minute, and leave no trace', async () => {
    for (let i = 0; i < 25; i++) expect(await postWithKey(BEN_KEY)).toBe('bad-key');
    expect(await t.admin('select * from private.posting_key_uses')).toEqual([]);
    expect(await postWithKey(ANA_KEY)).toBe('posted-no-group');
  });

  it('resetting a key also stops the old key from naming its owner', async () => {
    await t.as(ana, 'select set_posting_key($1)', [BEN_KEY]);
    const [row] = await t.as<{ name: string | null }>(null, 'select check_posting_key($1) as name', [ANA_KEY]);
    expect(row!.name).toBeNull();
  });
});

describe('a key can’t post more than the app could', () => {
  it('posts carry no screenshot and the owner’s id, even when called signed in as someone else', async () => {
    expect(await postWithKey(ANA_KEY, { as: ben })).toBe('posted-no-group');
    const [post] = await t.admin<{ member_id: string; screenshot_path: string | null }>(
      'select member_id, screenshot_path from posts',
    );
    expect(post).toEqual({ member_id: ana, screenshot_path: null });
  });

  it('there is no other version of post_with_key with more arguments', async () => {
    const rows = await t.admin(`select 1 from pg_proc where proname = 'post_with_key'`);
    expect(rows).toHaveLength(1);
  });

  it('still checks text length, failures, the day and the puzzle', async () => {
    await expect(postWithKey(ANA_KEY, { text: '' })).rejects.toThrow(/check/);
    await expect(postWithKey(ANA_KEY, { text: 'x'.repeat(2001) })).rejects.toThrow(/check/);
    await expect(postWithKey(ANA_KEY, { game: 'krillion', puzzle: '295', value: null })).rejects.toThrow(
      /can be failed/,
    );
    await expect(postWithKey(ANA_KEY, { day: daysFromNow(2) })).rejects.toThrow(/Only today/);
    await expect(postWithKey(ANA_KEY, { puzzle: wordleFor(daysFromNow(-1)) })).rejects.toThrow(/another day/);
    await expect(postWithKey(ANA_KEY, { game: 'not-a-game', puzzle: '1' })).rejects.toThrow(/foreign key/);
    expect(await t.admin('select * from posts')).toEqual([]);
  });

  it('one post per puzzle, even on another day', async () => {
    expect(await postWithKey(ANA_KEY, { game: 'krillion', puzzle: '295', value: 10 })).toBe('posted-no-group');
    expect(await postWithKey(ANA_KEY, { game: 'krillion', puzzle: '295', value: 20, day: daysFromNow(-1) })).toBe(
      'duplicate',
    );
  });

  it('a key post and an app post for the same game and day collide', async () => {
    await t.as(
      ana,
      `insert into posts (game_id, puzzle_id, day, value, failed, text) values ('wordle', $1, $2, 4, false, 'W')`,
      [wordleFor(today()), today()],
    );
    expect(await postWithKey(ANA_KEY)).toBe('duplicate');
  });
});
