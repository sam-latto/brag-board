// @vitest-environment node
// api/share.js is built from src/ and committed (Vercel runs it as is).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const bundle = readFileSync('api/share.js', 'utf8');
// A plain JS file with no types: imported by address so TypeScript doesn't look for them.
const BUNDLE_URL = new URL('../../api/share.js', import.meta.url).href;
const HASH_URL = new URL('../../scripts/apiSourceHash.mjs', import.meta.url).href;

describe('api/share.js', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('is up to date with its sources (run `npm run build:api` if not)', async () => {
    const header = /from (.+) \(source ([0-9a-f]{16})\)/.exec(bundle.split('\n')[0] ?? '');
    expect(header).not.toBeNull();
    const { apiSourceHash } = (await import(/* @vite-ignore */ HASH_URL)) as {
      apiSourceHash: (paths: string[]) => string;
    };
    expect(apiSourceHash(header![1]!.split(', '))).toBe(header![2]);
  });

  it('has no imports, so Vercel can run it as one file', () => {
    expect(bundle).not.toMatch(/^\s*import\s/m);
    expect(bundle).not.toMatch(/require\(/);
  });

  it('answers a POST end to end', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify('Maya'))),
    );
    const { POST, GET } = (await import(/* @vite-ignore */ BUNDLE_URL)) as {
      POST: (r: Request) => Promise<Response>;
      GET: () => Response;
    };
    const response = await POST(
      new Request('https://x/api/share', {
        method: 'POST',
        body: JSON.stringify({ text: 'Brag Board test', key: 'bb_' + 'A'.repeat(32) }),
      }),
    );
    expect(response.headers.get('content-type')).toMatch(/text\/plain/);
    expect(await response.text()).toBe('Connected as Maya ✓ Nothing was posted.');
    expect(GET().status).toBe(405);
    const huge = await POST(new Request('https://x/api/share', { method: 'POST', body: 'x'.repeat(40_000) }));
    expect(await huge.text()).toMatch(/too long/);
  });
});
