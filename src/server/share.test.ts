// @vitest-environment node
// The replies the iPhone Shortcut shows, with a fake database.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SHORTCUT_TEST_MESSAGE as TEST_MESSAGE } from '../lib/shortcutTestMessage';
import { REPLIES, readShareBody, replyToShare, type Rpc } from './share';
import { supabaseRpc } from './vercelShare';

const fixture = (name: string) => readFileSync(`fixtures/shares/${name}.txt`, 'utf8');
const WORDLE = fixture('wordle-6-hard'); // Wordle 2,007, the puzzle for 2026-12-17
const KRILLION = fixture('krillion-295');
const NOW = new Date('2026-12-17T15:00:00Z');
const KEY = 'bb_' + 'A'.repeat(32);

function db(data: unknown = 'posted', error: string | null = null) {
  return vi.fn<Rpc>(async () => ({ data, error }));
}
const share = (rpc: Rpc, body: Record<string, unknown>) =>
  replyToShare({ key: KEY, date: '2026-12-17', ...body }, rpc, NOW);

describe('posting a result', () => {
  it('reads the score and posts it with the key', async () => {
    const rpc = db('posted');
    expect(await share(rpc, { text: WORDLE })).toBe('Posted Wordle 6/6* ✓'); // * is hard mode
    expect(rpc).toHaveBeenCalledWith('post_with_key', {
      key: KEY,
      game_id: 'wordle',
      puzzle_id: '2007',
      day: '2026-12-17',
      value: 6,
      failed: false,
      text: WORDLE.trim(),
    });
  });

  it('files undated games under the phone’s own day', async () => {
    const rpc = db('posted');
    await share(rpc, { text: KRILLION, date: '2026-12-18T00:30:00+09:00' });
    expect(rpc.mock.calls[0]![1]).toMatchObject({ game_id: 'krillion', day: '2026-12-18', value: 295 });
  });

  it('ignores a phone date more than a day off', async () => {
    const rpc = db('posted');
    await share(rpc, { text: KRILLION, date: '2031-01-01' });
    expect(rpc.mock.calls[0]![1]).toMatchObject({ day: '2026-12-17' });
  });

  it('says when no group plays the game', async () => {
    expect(await share(db('posted-no-group'), { text: KRILLION })).toBe(
      'Posted Krillion 295 ✓ None of your groups plays Krillion yet, so it’s not on a board.',
    );
  });

  it('says when it was already posted', async () => {
    expect(await share(db('duplicate'), { text: WORDLE })).toBe(
      'You already posted Wordle today. One score per game per day.',
    );
  });

  it('refuses an older puzzle without asking the database', async () => {
    const rpc = db();
    const later = new Date('2026-12-20T15:00:00Z');
    expect(await replyToShare({ key: KEY, text: WORDLE, date: '2026-12-20' }, rpc, later)).toBe(
      'That’s an older Wordle. Only today’s and yesterday’s puzzles can be posted.',
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('problems', () => {
  it('a missing, wrong or reset key', async () => {
    expect(await replyToShare({ text: WORDLE }, db(), NOW)).toBe(REPLIES.badKey);
    expect(await share(db('bad-key'), { text: WORDLE })).toBe(REPLIES.badKey);
  });

  it('nothing shared, something else shared, or far too much', async () => {
    const rpc = db();
    expect(await share(rpc, { text: '   ' })).toBe(REPLIES.nothing);
    expect(await share(rpc, { text: 'see you at lunch' })).toBe(REPLIES.unrecognized);
    expect(await share(rpc, { text: WORDLE + 'x'.repeat(3000) })).toBe(REPLIES.tooLong);
    // Only counted as unreadable, without the text.
    const counted = ['record_shortcut_failure', { key: KEY, event: 'unreadable', game: null }];
    expect(rpc.mock.calls).toEqual([counted, counted]);
  });

  it('counts a score that didn’t save, but not a rate limit', async () => {
    const failed = db(null, 'relation "posts" does not exist');
    await share(failed, { text: WORDLE });
    expect(failed).toHaveBeenLastCalledWith('record_shortcut_failure', {
      key: KEY,
      event: 'post-failed',
      game: 'wordle',
    });
    const limited = db(null, 'Too many tries');
    await share(limited, { text: WORDLE });
    expect(limited).toHaveBeenCalledTimes(1);
  });

  it('replies even when counting the failure never finishes', async () => {
    vi.useFakeTimers();
    try {
      const hanging = vi.fn<Rpc>(() => new Promise(() => {}));
      const replied = vi.fn();
      void share(hanging, { text: 'see you at lunch' }).then(replied);
      await vi.advanceTimersByTimeAsync(5000);
      expect(replied).toHaveBeenCalledWith(REPLIES.unrecognized);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never echoes the shared text back', async () => {
    const reply = await share(db(), { text: '<script>alert(1)</script> my secret' });
    expect(reply).not.toMatch(/script|secret/);
  });

  it('passes on only known database errors', async () => {
    expect(await share(db(null, 'Too many tries'), { text: WORDLE })).toBe(REPLIES.tooMany);
    expect(await share(db(null, 'That isn’t a possible score for this game'), { text: WORDLE })).toBe(
      'That doesn’t look like a real Wordle score, so it wasn’t posted.',
    );
    expect(await share(db(null, 'relation "posts" does not exist'), { text: WORDLE })).toBe(REPLIES.serverError);
    expect(await share(db('something odd'), { text: WORDLE })).toBe(REPLIES.serverError);
  });

  it('copes with a body that isn’t what the Shortcut sends', async () => {
    for (const body of [null, 'text', 42, [], { text: 5, key: {} }]) {
      expect(await replyToShare(body, db(), NOW)).toBe(REPLIES.badKey);
    }
    expect(readShareBody({ key: `  ${KEY}\n` }, NOW).key).toBe(KEY);
  });
});

describe('the test message', () => {
  it('names the key’s owner and posts nothing', async () => {
    const rpc = db('Maya');
    expect(await share(rpc, { text: ` ${TEST_MESSAGE}\n` })).toBe('Connected as Maya ✓ Nothing was posted.');
    expect(rpc).toHaveBeenCalledWith('check_posting_key', { key: KEY });
  });

  it('says so for a wrong key', async () => {
    expect(await share(db(null), { text: TEST_MESSAGE })).toBe(REPLIES.badKey);
  });
});

describe('calling the database', () => {
  it('uses only the public key, and reads errors', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: 'Too many tries' }), { status: 400 }));
    const rpc = supabaseRpc('https://x.supabase.co/', 'anon-key', fetchImpl as typeof fetch);
    expect(await rpc('post_with_key', { key: KEY })).toEqual({ data: null, error: 'Too many tries' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/post_with_key');
    expect(init.headers).toMatchObject({ apikey: 'anon-key' });
  });

  it('reports a network failure or missing settings as an error', async () => {
    const down = supabaseRpc('https://x.supabase.co', 'k', (async () => {
      throw new Error('offline');
    }) as typeof fetch);
    expect((await down('f', {})).error).toBe('Network error');
    expect((await supabaseRpc('', '')('f', {})).error).toBe('Not configured');
  });
});
