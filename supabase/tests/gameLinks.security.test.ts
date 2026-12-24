// @vitest-environment node
// Attacks on links for games people add, straight at the database, and a generated
// comparison of the database's address check with the app's (src/games/links.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import { addedGameLink, checkGameLink, safeGameUrl } from '../../src/games/links';
import { createTestDb, type TestDb } from './harness';

const LINK = 'https://chainle.io/';
const EVIL = 'https://evil.example/';
const REFUSED = 'Only the person who added a game can change its link';

let t: TestDb;
let ana: string;
let ben: string;
let made = 0;

async function person() {
  const id = await t.createUser();
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, 'Someone']);
  return id;
}
async function addGame(who: string, link: string | null = null) {
  const name = `Target ${(made += 1)}`;
  const [row] = await t.as<{ id: string }>(
    who,
    `select add_my_custom_game($1, 'higher', $1, 1::smallint, 0::smallint, $2) as id`,
    [name, link],
  );
  return row!.id;
}
const setLink = (who: string | null, game: string, link: string | null) =>
  t.as(who, 'select set_game_link($1, $2)', [game, link]);
const linkOf = async (game: string) =>
  (await t.admin<{ url: string | null }>('select url from games where id = $1', [game]))[0]!.url;

beforeAll(async () => {
  t = await createTestDb();
  ana = await person();
  ben = await person();
}, 30_000);

describe('the app’s check against the database’s', () => {
  /** Which of these the check on games.url accepts, using the check exactly as the database has it. */
  async function databaseAccepts(links: string[]): Promise<boolean[]> {
    const [check] = await t.admin<{ def: string }>(
      `select pg_get_constraintdef(oid) as def from pg_constraint
       where conrelid = 'public.games'::regclass and conname = 'games_url_check'`,
    );
    const rows = await t.admin<{ ok: boolean }>(
      `select (${check!.def.replace(/^CHECK/, '')}) as ok from unnest($1::text[]) with ordinality as u(url, n) order by n`,
      [links],
    );
    return rows.map((r) => r.ok);
  }

  // Always the same "random" addresses, so a failure can be repeated.
  function randomizer(seed: number) {
    let a = seed;
    return (max: number) => {
      a = (a + 0x6d2b79f5) | 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) % max;
    };
  }
  const STARTS = [
    'https://',
    'https://',
    'https://',
    'https://',
    'HTTPS://',
    '',
    'http://',
    'https:',
    '//',
    'javascript:',
  ];
  const PIECES = [
    ...['chainle', 'evil', 'www', 'xn--', 'bücher', 'а', '0x7f', '127', '1', 'A', '-', '--', '_', 'io', 'example'],
    ...['.', '.', '.', '.', '。', '..', '/', '/', '//', '\\', '?', '#', '@', ':', ':443', ':81', '%', '%2e', '%00'],
    ...[' ', '\n', '\r\n', '\t', '\u0001', '\u007f', '\u0085', '\u00a0', '\u00ad', '\u200b', '\u202e', '\u2028'],
    ...['\ufeff', '"', "'", '<', '>', '`', '{', '}', '|', '^', '[', ']', '(', ')', '&', ';', '=', '~', '!', '$', '*'],
    ...['+', ',', 'é', '🔗', '⁄', '０', 'ſ', 'K', 'a'.repeat(140)],
  ];
  function generated(seed: number, count: number) {
    const pick = randomizer(seed);
    return Array.from({ length: count }, () => {
      const site = pick(2) ? ['chainle.io', 'www.a-b.co.uk', 'xn--bcher-kva.example'][pick(3)]! : '';
      const rest = Array.from({ length: pick(7) }, () => PIECES[pick(PIECES.length)]!).join('');
      return `${STARTS[pick(STARTS.length)]!}${site}${rest}`;
    });
  }

  it('saves everything the app accepts, whatever was typed', async () => {
    const accepted = generated(1, 8000).flatMap((typed) => {
      const checked = checkGameLink(typed);
      return checked.ok ? [checked.url] : [];
    });
    expect(accepted.length).toBeGreaterThan(500);
    const ok = await databaseAccepts(accepted);
    expect(accepted.filter((_, i) => !ok[i])).toEqual([]);
    // And the app shows it again as it was saved.
    expect(accepted.filter((url) => addedGameLink(url)?.url !== url)).toEqual([]);
  });

  it('agrees on addresses sent as they are, except ones a browser would rewrite', async () => {
    // Half get the slash a saved address needs, or almost none would get past the first check.
    const links = generated(2, 16000).map((link, i) => (i % 2 ? link : link.replace(/^(https:\/\/[^/]+)/, '$1/')));
    const ok = await databaseAccepts(links);
    expect(ok.filter(Boolean).length).toBeGreaterThan(200);
    expect(links.filter((url, i) => addedGameLink(url) !== null && !ok[i])).toEqual([]);
    // The app may show fewer, never a different address from the one saved.
    expect(links.filter((url, i) => ok[i] && !addedGameLink(url) && safeGameUrl(url) === url)).toEqual([]);
  });

  it('agrees on one character at a time, in the site and after it', async () => {
    const characters = Array.from({ length: 0x2100 }, (_, i) => String.fromCharCode(i + 1));
    const links = characters.flatMap((c) => [`https://a${c}b.example/`, `https://a.example/x${c}`, `${LINK}${c}`]);
    const ok = await databaseAccepts(links);
    expect(links.filter((url, i) => ok[i] && !/^[\x21-\x7e]+$/.test(url))).toEqual([]);
    expect(links.filter((url, i) => addedGameLink(url) !== null && !ok[i])).toEqual([]);
  });

  it('agrees on the longest link', async () => {
    const longest = LINK + 'a'.repeat(300 - LINK.length);
    expect(await databaseAccepts([longest, `${longest}a`])).toEqual([true, false]);
    expect([checkGameLink(longest).ok, checkGameLink(`${longest}a`).ok]).toEqual([true, false]);
  });
});

describe('saving a hostile address', () => {
  it('refuses very long text quickly', async () => {
    const game = await addGame(ana, LINK);
    const start = performance.now();
    for (const link of [
      `https://${'a'.repeat(500_000)}`,
      `https://${'a.'.repeat(250_000)}!`,
      `${LINK}${'a'.repeat(500_000)}`,
    ])
      await expect(setLink(ana, game, link)).rejects.toThrow(/check constraint/);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(await linkOf(game)).toBe(LINK);
  });

  it('checks it through every function that takes one, and adds no game', async () => {
    for (const add of [
      `select add_custom_game(null, 'Bad Link', 'higher', 'Bad Link', 1::smallint, 0::smallint, $1)`,
      `select add_my_custom_game('Bad Link', 'higher', 'Bad Link', 1::smallint, 0::smallint, $1)`,
    ])
      for (const link of ['javascript:alert(1)', `${LINK}\n`, ' ', 'https://10.0.0.1/'])
        await expect(t.as(ben, add, [link])).rejects.toThrow(/check constraint/);
    expect(await t.admin(`select 1 from games where name = 'Bad Link'`)).toEqual([]);
  });
});

describe('getting round the functions', () => {
  it('leaves one version of each, so an older app’s call can’t be ambiguous or skip the check', async () => {
    const rows = await t.admin(
      `select proname, count(*)::int as versions, max(pronargs)::int as inputs, max(pronargdefaults)::int as optional
       from pg_proc where pronamespace = 'public'::regnamespace
         and proname in ('add_custom_game', 'add_my_custom_game', 'set_game_link', 'my_added_games')
       group by proname order by proname`,
    );
    expect(rows).toEqual([
      { proname: 'add_custom_game', versions: 1, inputs: 7, optional: 1 },
      { proname: 'add_my_custom_game', versions: 1, inputs: 6, optional: 1 },
      { proname: 'my_added_games', versions: 1, inputs: 0, optional: 0 },
      { proname: 'set_game_link', versions: 1, inputs: 2, optional: 0 },
    ]);
  });

  it('still adds an older app’s game to a group, without a link', async () => {
    const [group] = await t.as<{ id: string }>(ana, `select create_group('Old phones', array['wordle']) as id`);
    const [row] = await t.as<{ id: string }>(
      ana,
      `select add_custom_game(target_group => $1, game_name => 'Older Phone', game_direction => 'higher',
         match => 'Older Phone', score_index => 1::smallint, puzzle_index => 0::smallint) as id`,
      [group!.id],
    );
    expect(await linkOf(row!.id)).toBeNull();
    expect(await t.as(ana, 'select 1 as here from group_games where game_id = $1', [row!.id])).toHaveLength(1);
    await expect(
      t.as(ben, `select add_custom_game($1, 'Not Mine', 'higher', 'Not Mine', 1::smallint, 0::smallint, $2)`, [
        group!.id,
        LINK,
      ]),
    ).rejects.toThrow('Only members can change a group');
  });

  it('refuses every function when signed out', async () => {
    const game = await addGame(ana, LINK);
    for (const call of [
      `select add_custom_game(null, 'Out', 'higher', 'Out', 1::smallint, 0::smallint, '${EVIL}')`,
      `select add_my_custom_game('Out', 'higher', 'Out', 1::smallint, 0::smallint)`,
      `select set_game_link('${game}', '${EVIL}')`,
      `select url from games`,
    ])
      await expect(t.as(null, call)).rejects.toThrow(/permission denied/);
    // A signed-in request with nobody's id in it owns nothing, even a game nobody owns.
    await t.admin('update games set created_by = null where id = $1', [game]);
    await expect(
      t.db.transaction(async (tx) => {
        await tx.exec('set local role authenticated');
        await tx.query('select set_game_link($1, $2)', [game, EVIL]);
      }),
    ).rejects.toThrow('Sign in first');
    await expect(setLink(ana, game, EVIL)).rejects.toThrow(REFUSED);
    expect(await linkOf(game)).toBe(LINK);
  });

  it('refuses writing to games directly', async () => {
    const game = await addGame(ana, LINK);
    const insert = `insert into games (id, name, direction, kind, match_text, score_index, url)
      values ($1, 'Direct', 'higher', 'custom', 'Direct', 1, '${EVIL}')`;
    await expect(t.as(ana, insert, ['direct'])).rejects.toThrow(/row-level security|permission denied/);
    await expect(t.as(ana, `${insert} on conflict (id) do update set url = excluded.url`, [game])).rejects.toThrow(
      /row-level security|permission denied/,
    );
    await t.as(ana, 'delete from games where id = $1', [game]).catch(() => undefined);
    expect(await linkOf(game)).toBe(LINK);
  });

  it('refuses a built-in game even to someone recorded as adding it', async () => {
    await t.admin(`update games set created_by = $1 where id = 'wordle'`, [ana]);
    await expect(setLink(ana, 'wordle', EVIL)).rejects.toThrow(REFUSED);
    await t.admin(`update games set created_by = null where id = 'wordle'`);
  });
});

it('gives nothing away about who added a game', async () => {
  const game = await addGame(ana, LINK);
  for (const query of [
    `select id from games where created_by = '${ana}'`,
    'select id from games order by created_by',
    'select g from games g',
    'select to_jsonb(g) from games g',
    'select count(created_by) from games',
  ])
    await expect(t.as(ben, query)).rejects.toThrow(/permission denied/);
  // The same answer for someone else's game, whether or not the change would do anything.
  for (const [target, link] of [
    [game, LINK],
    [game, 'not a link'],
    ['no-such-game', 'not a link'],
  ] as const)
    await expect(setLink(ben, target, link)).rejects.toThrow(REFUSED);
});

describe('the limit of 10 changes a day', () => {
  it('counts every game together, and can’t be reset', async () => {
    const cy = await person();
    const games = [await addGame(cy), await addGame(cy)];
    for (let i = 0; i < 10; i++) await setLink(cy, games[i % 2]!, i < 5 ? `https://a${i}.example/` : `${LINK}${i}`);
    const stuck = () => expect(setLink(cy, games[0]!, EVIL)).rejects.toThrow(/changed links a lot today/);
    await stuck();
    await expect(t.as(cy, 'delete from private.game_link_changes')).rejects.toThrow(/permission denied/);
    await t.as(cy, 'delete from profiles where id = $1', [cy]).catch(() => undefined);
    await stuck();
    expect(await linkOf(games[0]!)).toBe(`${LINK}8`);
  });

  it('isn’t used up by refused links or by someone else trying', async () => {
    const cy = await person();
    const game = await addGame(cy);
    for (let i = 0; i < 11; i++) {
      await expect(setLink(cy, game, 'http://x.example/')).rejects.toThrow(/check constraint/);
      await expect(setLink(ben, game, EVIL)).rejects.toThrow(REFUSED);
    }
    await setLink(cy, game, LINK);
    expect(await linkOf(game)).toBe(LINK);
  });
});
