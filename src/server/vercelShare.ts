// The /api/share endpoint on Vercel, for the iPhone Shortcut "Add to Brag Board".
// Built into api/share.js by `npm run build:api` (scripts/build-api.mjs), so
// Vercel runs one plain file. Never log request bodies here: they hold the key.
import { REPLIES, replyToShare, type Rpc } from './share';

/**
 * Longest body accepted. A result is at most 2,000 characters, but emoji take up
 * to 12 bytes each once JSON-escaped, so this leaves room for a full one plus the key.
 */
const MAX_BODY_BYTES = 32 * 1024;
const bytes = (text: string) => new TextEncoder().encode(text).length;

export async function POST(request: Request): Promise<Response> {
  // Refuse a body that says it's too big before reading it.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return reply(REPLIES.tooLong);
  const raw = await request.text();
  if (bytes(raw) > MAX_BODY_BYTES) return reply(REPLIES.tooLong);
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // Not JSON: replyToShare treats it as a missing key.
  }
  return reply(await replyToShare(body, supabaseRpc()));
}

export function GET(): Response {
  return reply('Send a game result here with the Add to Brag Board Shortcut.', 405);
}

function reply(text: string, status = 200): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/** Calls a database function with the public (anon) key, like a signed-out app would. */
export function supabaseRpc(
  url = process.env.VITE_SUPABASE_URL,
  anonKey = process.env.VITE_SUPABASE_ANON_KEY,
  fetchImpl: typeof fetch = fetch,
): Rpc {
  return async (fn, args) => {
    if (!url || !anonKey) return { data: null, error: 'Not configured' };
    try {
      const response = await fetchImpl(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      const json: unknown = await response.json().catch(() => null);
      if (response.ok) return { data: json, error: null };
      const message = typeof json === 'object' && json !== null ? (json as { message?: unknown }).message : null;
      return { data: null, error: typeof message === 'string' ? message : `HTTP ${response.status}` };
    } catch {
      return { data: null, error: 'Network error' };
    }
  };
}
