// Gets the latest usage numbers, writes them into one page on this computer and
// opens it in the browser. Run by `npm run dashboard` and by the desktop icon.
// Everything that can go wrong is shown as a page, since the icon has no terminal.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { dashboardPage, messagePage, RANGES } from './render.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ENV_FILE = join(ROOT, '.env.local');
const OUTPUT = join(ROOT, 'dashboard', 'output');
const TIMEOUT_MS = 20_000;

const readEnv = () => (existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {});

/** The dashboard key, made the first time. No VITE_ prefix, so it's never built into the app. */
function dashboardKey(env) {
  if (env.DASHBOARD_KEY) return env.DASHBOARD_KEY;
  const key = `bbd_${randomBytes(32).toString('hex')}`;
  appendFileSync(
    ENV_FILE,
    `\n# Opens the usage dashboard (dashboard/README.md). Never share it.\nDASHBOARD_KEY=${key}\n`,
  );
  return key;
}

/** Saves the key's hash, which is all the database needs. The key itself stays here. */
const setKeySql = (key) => `insert into private.stats_key (key_hash)
values ('${createHash('sha256').update(key).digest('hex')}')
on conflict (only_row) do update set key_hash = excluded.key_hash;`;

async function getStats(url, anonKey, key, days) {
  const response = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/usage_stats`, {
    method: 'POST',
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, days }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  if (response.ok) return body;
  throw Object.assign(new Error(body?.message ?? `HTTP ${response.status}`), { code: body?.code });
}

function problemPage(error, key) {
  // PostgREST's code for a function that isn't there.
  if (error.code === 'PGRST202') {
    return messagePage('Finish setting up the dashboard', [
      'The database doesn’t have the usage numbers yet. In Supabase, open the SQL editor and run the migration file supabase/migrations/20261228000100_usage_stats.sql.',
      'Then open the dashboard again for the last step.',
    ]);
  }
  if (/Wrong dashboard key/.test(error.message)) {
    return messagePage(
      'Connect this computer',
      [
        'Run this in the Supabase SQL editor, then open the dashboard again. It lets this computer read the numbers, and stops any other key from working.',
      ],
      setKeySql(key),
    );
  }
  return messagePage('Couldn’t get the numbers', [
    'Check your internet connection and open the dashboard again. If it keeps happening, check that the Supabase project is running.',
    `Details: ${error.message}`,
  ]);
}

async function makePage() {
  const env = readEnv();
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey } = env;
  if (!url || !anonKey) {
    return messagePage('No database to read', [
      'The file .env.local needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. See .env.example.',
    ]);
  }
  const key = dashboardKey(env);
  try {
    const stats = await Promise.all(RANGES.map((days) => getStats(url, anonKey, key, days)));
    return dashboardPage(Object.fromEntries(RANGES.map((days, i) => [days, stats[i]])), new Date());
  } catch (error) {
    return problemPage(error, key);
  }
}

function openInBrowser(file) {
  const address = pathToFileURL(file).href;
  const [command, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', address]]
      : [process.platform === 'darwin' ? 'open' : 'xdg-open', [address]];
  spawn(command, args, { detached: true, stdio: 'ignore' }).unref();
}

const file = join(OUTPUT, 'index.html');
mkdirSync(OUTPUT, { recursive: true });
writeFileSync(file, await makePage());
if (process.argv.includes('--no-open')) console.log(file);
else openInBrowser(file);
