// @vitest-environment node
// /api/share treats everything it's sent as untrusted, and never leaks the key.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { replyToShare, type Rpc } from './share';
import { POST } from './vercelShare';

const KEY = 'bb_' + 'K'.repeat(32);
const NOW = new Date('2026-12-17T15:00:00Z');
const WORDLE = readFileSync('fixtures/shares/wordle-6-hard.txt', 'utf8');

const failing = (message: string) => vi.fn<Rpc>(async () => ({ data: null, error: message }));

describe('replies', () => {
  it('never include the key, even when a database error does', async () => {
    for (const text of [WORDLE, 'Brag Board test']) {
      const reply = await replyToShare({ key: KEY, text, date: '2026-12-17' }, failing(`bad key ${KEY}`), NOW);
      expect(reply).not.toContain(KEY);
      expect(reply).not.toContain('K'.repeat(8));
    }
  });

  it('never pass on internal error details', async () => {
    const reply = await replyToShare(
      { key: KEY, text: WORDLE, date: '2026-12-17' },
      failing('permission denied for table posts at private.use_posting_key line 12'),
      NOW,
    );
    expect(reply).not.toMatch(/permission|private|posts|line/);
  });

  it('only sends the parsed score fields to the database, not extra body fields', async () => {
    const rpc = vi.fn<Rpc>(async () => ({ data: 'posted', error: null }));
    await replyToShare(
      { key: KEY, text: WORDLE, date: '2026-12-17', member_id: 'someone-else', screenshot_path: 'x/y.jpg' },
      rpc,
      NOW,
    );
    expect(Object.keys(rpc.mock.calls[0]![1]).sort()).toEqual(
      ['day', 'failed', 'game_id', 'key', 'puzzle_id', 'text', 'value'].sort(),
    );
  });
});

describe('the endpoint', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function stubDb(reply: unknown = 'posted') {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(reply)));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  const post = (body: string) => POST(new Request('https://x/api/share', { method: 'POST', body }));

  it('logs nothing, so the key never reaches the logs', async () => {
    stubDb();
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    await post(JSON.stringify({ key: KEY, text: WORDLE, date: '2026-12-17' }));
    await post('{not json');
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it('refuses a body over the limit without calling the database', async () => {
    const fetchMock = stubDb();
    const reply = await post(JSON.stringify({ key: KEY, text: 'x'.repeat(40_000) }));
    expect(await reply.text()).toMatch(/too long/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('replies as plain text that browsers won’t cache, and echoes no HTML', async () => {
    stubDb();
    const reply = await post(JSON.stringify({ key: KEY, text: '<img src=x onerror=alert(1)>' }));
    expect(reply.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(reply.headers.get('cache-control')).toBe('no-store');
    expect(await reply.text()).not.toMatch(/<|onerror/);
  });

  it('a key sent as a non-string or with no key never calls the database', async () => {
    const fetchMock = stubDb();
    for (const body of [JSON.stringify({ key: ['x'], text: WORDLE }), JSON.stringify({ text: WORDLE }), '']) {
      await post(body);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the committed bundle', () => {
  const bundle = readFileSync('api/share.js', 'utf8');
  it('holds no keys or secrets', () => {
    expect(bundle).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // a JWT, such as an anon or service_role key
    expect(bundle).not.toMatch(/service_role|SERVICE_ROLE|sb_secret_/i);
    expect(bundle).not.toMatch(/bb_[A-Za-z0-9]{32}/);
    expect(bundle).not.toMatch(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
    expect(bundle).not.toMatch(/console\./);
  });
});
