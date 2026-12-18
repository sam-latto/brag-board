// @vitest-environment node
// Posting keys: the iPhone Shortcut posts with a key that can only post for its owner.
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string;
let ben: string;

const KEY = 'bb_' + 'A'.repeat(28) + '7QXM';
const OTHER_KEY = 'bb_' + 'B'.repeat(32);
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const wordleFor = (day: string) => String(Math.round((Date.parse(day) - Date.parse('2021-06-19')) / 86_400_000));

async function profile(id: string, name: string) {
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
}

/** Posts a Wordle with a key, signed out, as /api/share does. */
async function postWithKey(key: string, value: number | null = 3, day = today()) {
  const [row] = await t.as<{ status: string }>(
    null,
    `select post_with_key($1, 'wordle', $2, $3, $4, $5, 'Wordle 3/6') as status`,
    [key, wordleFor(day), day, value, value === null],
  );
  return row!.status;
}

beforeEach(async () => {
  t = await createTestDb();
  ana = await t.createUser();
  ben = await t.createUser();
  await profile(ana, 'Ana');
  await profile(ben, 'Ben');
}, 30_000);

describe('setting a key (signed in)', () => {
  it('keeps only a hash and the last 4 characters', async () => {
    await t.as(ana, 'select set_posting_key($1)', [KEY]);
    const [row] = await t.admin<{ key_hash: string; last4: string }>('select * from private.posting_keys');
    expect(row!.last4).toBe('7QXM');
    expect(row!.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(KEY);
  });

  it('shows the owner only their own key’s details', async () => {
    await t.as(ana, 'select set_posting_key($1)', [KEY]);
    expect(await t.as(ana, 'select * from my_posting_key()')).toEqual([
      expect.objectContaining({ last4: '7QXM', last_used_at: null }),
    ]);
    expect(await t.as(ben, 'select * from my_posting_key()')).toEqual([]);
  });

  it('refuses anything that isn’t a key, and signed-out callers', async () => {
    await expect(t.as(ana, 'select set_posting_key($1)', ['hunter2'])).rejects.toThrow(/isn't a posting key/);
    await expect(t.as(null, 'select set_posting_key($1)', [KEY])).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from my_posting_key()')).rejects.toThrow(/permission denied/);
  });

  it('can’t read the key tables directly', async () => {
    await t.as(ana, 'select set_posting_key($1)', [KEY]);
    await expect(t.as(ana, 'select * from private.posting_keys')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, 'select * from private.posting_keys')).rejects.toThrow(/permission denied/);
  });

  it('can’t take a key someone else already uses', async () => {
    await t.as(ana, 'select set_posting_key($1)', [KEY]);
    await expect(t.as(ben, 'select set_posting_key($1)', [KEY])).rejects.toThrow(/unique|duplicate/);
  });
});

describe('posting with a key (signed out)', () => {
  beforeEach(async () => {
    await t.as(ana, 'select set_posting_key($1)', [KEY]);
  });

  it('posts for the key’s owner, and says whether a group plays the game', async () => {
    expect(await postWithKey(KEY)).toBe('posted-no-group');
    const [post] = await t.admin<{ member_id: string }>('select member_id from posts');
    expect(post!.member_id).toBe(ana);

    await t.as(ana, `select create_group('Lunch Crew', array['krillion'])`);
    await t.as(ana, `select create_group('Words', array['wordle'])`);
    await t.admin('delete from posts');
    expect(await postWithKey(KEY)).toBe('posted');
  });

  it('records when the key was last used', async () => {
    await postWithKey(KEY);
    const [row] = await t.as<{ last_used_at: string | null }>(ana, 'select last_used_at from my_posting_key()');
    expect(row!.last_used_at).not.toBeNull();
  });

  it('allows one score per game per day', async () => {
    expect(await postWithKey(KEY, 3)).toBe('posted-no-group');
    expect(await postWithKey(KEY, 2)).toBe('duplicate');
  });

  it('still checks the score and the day', async () => {
    await expect(postWithKey(KEY, 9)).rejects.toThrow(/possible score/);
    await expect(postWithKey(KEY, 3, daysAgo(5))).rejects.toThrow(/Only today/);
  });

  it('refuses a wrong, malformed or reset key', async () => {
    expect(await postWithKey(OTHER_KEY)).toBe('bad-key');
    expect(await postWithKey('nonsense')).toBe('bad-key');
    await t.as(ana, 'select set_posting_key($1)', [OTHER_KEY]);
    expect(await postWithKey(KEY)).toBe('bad-key');
    expect(await postWithKey(OTHER_KEY)).toBe('posted-no-group');
    expect(await t.admin('select * from posts')).toHaveLength(1);
  });

  it('limits a key to 20 uses a minute', async () => {
    for (let i = 0; i < 20; i++) await t.as(null, 'select check_posting_key($1)', [KEY]);
    await expect(t.as(null, 'select check_posting_key($1)', [KEY])).rejects.toThrow(/Too many tries/);
    await expect(postWithKey(KEY)).rejects.toThrow(/Too many tries/);
  });

  it('the test message gives the owner’s name, and posts nothing', async () => {
    const [row] = await t.as<{ name: string | null }>(null, 'select check_posting_key($1) as name', [KEY]);
    expect(row!.name).toBe('Ana');
    const [wrong] = await t.as<{ name: string | null }>(null, 'select check_posting_key($1) as name', [OTHER_KEY]);
    expect(wrong!.name).toBeNull();
    expect(await t.admin('select * from posts')).toEqual([]);
  });

  it('can’t be used signed out for anything else', async () => {
    await expect(t.as(null, 'select * from posts')).rejects.toThrow(/permission denied/);
    await expect(t.as(null, `select private.use_posting_key($1)`, [KEY])).rejects.toThrow(/permission denied/);
  });

  it('is removed with the account', async () => {
    await t.admin('delete from profiles where id = $1', [ana]);
    expect(await t.admin('select * from private.posting_keys')).toEqual([]);
  });
});
