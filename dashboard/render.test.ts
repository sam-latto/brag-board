// @vitest-environment node
// The dashboard page, drawn in a real document from what the database returns.
// People name the games they add, so a game's name must never become HTML or script.
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { createTestDb } from '../supabase/tests/harness';
import { dashboardPage, messagePage, RANGES } from './render.mjs';

const KEY = 'dashboard-key-for-tests';
const KEY_HASH = createHash('sha256').update(KEY).digest('hex');
const HOSTILE = [
  '</script><script>pwned=1</script>',
  '<img src=x onerror="pwned=1">',
  '<!--<script>pwned=1',
  '"><svg onload=pwned=1>',
  'Line\u2028break',
];

/** What usage_stats() returns for each of the page's periods, with a score and a failure per game. */
async function statsFromDatabase(gameNames: string[]) {
  const t = await createTestDb();
  await t.admin('insert into private.stats_key (key_hash) values ($1)', [KEY_HASH]);
  if (gameNames.length > 0) {
    const ana = await t.createUser();
    await t.admin(`insert into public.profiles (id, display_name) values ($1, 'Secret Name')`, [ana]);
    await t.as(ana, 'select public.record_open()');
    for (const [i, name] of gameNames.entries()) {
      const id = `game-${i}`;
      await t.admin(
        `insert into public.games (id, name, kind, direction, match_text, score_index)
         values ($1, $2, 'custom', 'higher', $3, 0)`,
        [id, name, `Game ${i} #`],
      );
      await t.as(
        ana,
        `insert into public.posts (game_id, puzzle_id, day, value, text)
         values ($1, '1', (now() at time zone 'utc')::date, 5, 'secret pasted text')`,
        [id],
      );
      await t.as(ana, `select public.record_event('post-failed', 'paste', 'iphone', $1, now())`, [id]);
    }
  }
  const byRange: Record<string, unknown> = {};
  for (const days of RANGES) {
    const [row] = await t.as<{ s: unknown }>(null, 'select public.usage_stats($1, $2) as s', [KEY, days]);
    byRange[days] = row!.s;
  }
  return byRange;
}

/** Opens the page and runs its script. (jsdom doesn't run module scripts, so it runs as a plain one.) */
function openPage(html: string) {
  const errors: unknown[] = [];
  const { window } = new JSDOM(html.replace('<script type="module">', '<script>'), {
    runScripts: 'dangerously',
    beforeParse: (w: Window) => w.addEventListener('error', (e) => errors.push(e.error ?? e.message)),
  });
  const texts = (selector: string) => Array.from(window.document.querySelectorAll(selector), (n) => n.textContent);
  return { window, document: window.document, errors, texts };
}

describe('the numbers page', () => {
  it('shows hostile game names as plain text, for every period', async () => {
    const { window, document, errors, texts } = openPage(dashboardPage(await statsFromDatabase(HOSTILE), new Date()));
    for (const [i, days] of RANGES.entries()) {
      document.querySelectorAll('.ranges button')[i].click();
      expect(texts('button[aria-pressed="true"]')).toEqual([`${days} days`]);
      expect(texts('.bars > span')).toEqual(expect.arrayContaining(HOSTILE));
      expect(texts('td')).toEqual(expect.arrayContaining(HOSTILE));
    }
    for (const track of document.querySelectorAll('.track')) track.dispatchEvent(new window.Event('mouseenter'));
    expect(errors).toEqual([]);
    expect(window.pwned).toBeUndefined();
    expect(document.querySelectorAll('script')).toHaveLength(2); // the numbers and the page's own
    expect(document.querySelectorAll('img, [onerror], [onload]')).toHaveLength(0);
  });

  it('has no names, pasted text or key, and loads nothing from elsewhere', async () => {
    const html = dashboardPage(await statsFromDatabase(['Tile Trail']), new Date());
    expect(html).toContain('Tile Trail');
    expect(html).not.toMatch(/secret/i);
    expect(html).not.toContain(KEY);
    expect(html).not.toContain(KEY_HASH);
    expect(html).toContain(`content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'"`);
    expect(html).not.toMatch(/(src|href)=|url\(|@import/);
  });

  it('draws with nobody signed up', async () => {
    const { document, errors, texts } = openPage(dashboardPage(await statsFromDatabase([]), new Date()));
    expect(errors).toEqual([]);
    expect(texts('h2')).toHaveLength(5);
    const shown = document.getElementById('dashboard').textContent;
    expect(shown).toContain('aren’t being counted yet');
    expect(shown).not.toMatch(/NaN|undefined|null|Infinity/);
  });
});

describe('the message page', () => {
  it('shows its title, text and SQL as plain text', () => {
    const { window, document, texts } = openPage(messagePage(HOSTILE[0], [HOSTILE[1]], `values ('a<b')`));
    expect(texts('h1, p, pre')).toEqual([HOSTILE[0], HOSTILE[1], `values ('a<b')`]);
    expect(document.querySelectorAll('script, img')).toHaveLength(0);
    expect(window.pwned).toBeUndefined();
  });

  it('leaves out the SQL box when there’s none', () => {
    expect(messagePage('Title', ['Text'])).not.toContain('<pre>');
  });
});
