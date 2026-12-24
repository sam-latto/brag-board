// @vitest-environment node
// Links for games people add: what's accepted, who can change one, and what stays hidden.
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, migrationSql, type TestDb } from './harness';

const MIGRATION = '20261224000200_game_links.sql';
const LINK = 'https://chainle.io/';

let t: TestDb;
let ana: string;
let ben: string;

async function person(db: TestDb, name: string) {
  const id = await db.createUser();
  await db.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

let made = 0;
/** Adds a game with a new name as `who`, and gives its id. */
async function addGame(who: string, link: string | null = null) {
  const name = `Game ${(made += 1)}`;
  const [row] = await t.as<{ id: string }>(
    who,
    `select add_my_custom_game($1, 'higher', $1, 1::smallint, 0::smallint, $2) as id`,
    [name, link],
  );
  return row!.id;
}
const linkOf = async (id: string) =>
  (await t.as<{ url: string | null }>(ben, 'select url from games where id = $1', [id]))[0]!.url;
const setLink = (who: string | null, game: string, link: string | null) =>
  t.as(who, 'select set_game_link($1, $2)', [game, link]);

beforeAll(async () => {
  t = await createTestDb();
  ana = await person(t, 'Ana');
  ben = await person(t, 'Ben');
}, 30_000);

describe('adding a game', () => {
  it('saves a link everyone signed in can read', async () => {
    expect(await linkOf(await addGame(ana, LINK))).toBe(LINK);
    expect(await linkOf(await addGame(ana, ''))).toBeNull();
  });

  it('still works from an older app, which sends no link', async () => {
    const cy = await person(t, 'Cy');
    const [row] = await t.as<{ id: string }>(
      cy,
      `select add_my_custom_game(game_name => 'Old App', game_direction => 'higher', match => 'Old App #',
         score_index => 1::smallint, puzzle_index => null) as id`,
    );
    expect(await linkOf(row!.id)).toBeNull();
    await t.as(
      cy,
      `select add_custom_game(target_group => null, game_name => 'Older App', game_direction => 'higher',
         match => 'Older App #', score_index => 1::smallint, puzzle_index => null)`,
    );
  });

  it('adds nothing when the link isn’t allowed', async () => {
    const cy = await person(t, 'Cy');
    await expect(addGame(cy, 'javascript:alert(1)')).rejects.toThrow(/check constraint/);
    expect(await t.as(cy, 'select * from my_added_games()')).toEqual([]);
  });
});

describe('which addresses are stored', () => {
  it.each([
    'https://www.nytimes.com/games/wordle/index.html?a=1&b=%20#top',
    'https://xn--bcher-kva.example/',
    'https://a.b-c.co.uk/@user',
  ])('accepts %s', async (link) => {
    expect(await linkOf(await addGame(await person(t, 'Cy'), link))).toBe(link);
  });

  it.each([
    'http://chainle.io/',
    'javascript:alert(1)',
    'data:text/html,x',
    ' https://chainle.io/',
    'https://chainle.io', // the app always sends the slash
    'https://user:pass@evil.example/',
    'https://chainle.io@evil.example/',
    'https://chainle.io:8443/',
    'https://127.0.0.1/',
    'https://[::1]/',
    'https://localhost/',
    'https://CHAINLE.io/',
    'https://chаinle.io/', // a Cyrillic "а"
    'https://chainle.io/a b',
    'https://chainle.io/"onclick="x',
    "https://chainle.io/'",
    'https://chainle.io/<script>',
    'https://chainle.io/\\evil',
    'https://chainle.io/\njavascript:alert(1)',
    'https://chainle.io/\u202egpj',
    `https://chainle.io/${'a'.repeat(300)}`,
  ])('refuses %j', async (link) => {
    const game = await addGame(await person(t, 'Cy'));
    const [owner] = await t.admin<{ created_by: string }>('select created_by from games where id = $1', [game]);
    await expect(setLink(owner!.created_by, game, link)).rejects.toThrow(/check constraint/);
    expect(await linkOf(game)).toBeNull();
  });
});

describe('changing a link', () => {
  it('lets the person who added the game add, change and remove it', async () => {
    const game = await addGame(ana);
    await setLink(ana, game, LINK);
    expect(await linkOf(game)).toBe(LINK);
    await setLink(ana, game, 'https://other.example/');
    expect(await linkOf(game)).toBe('https://other.example/');
    await setLink(ana, game, null);
    expect(await linkOf(game)).toBeNull();
  });

  it('refuses anyone else, and says the same for a game that doesn’t exist', async () => {
    const game = await addGame(ana, LINK);
    const refused = 'Only the person who added a game can change its link';
    await expect(setLink(ben, game, 'https://evil.example/')).rejects.toThrow(refused);
    await expect(setLink(ben, 'no-such-game', 'https://evil.example/')).rejects.toThrow(refused);
    await expect(setLink(ben, 'wordle', 'https://evil.example/')).rejects.toThrow(refused);
    await expect(setLink(null, game, null)).rejects.toThrow(/permission denied/);
    await t.as(ben, `update games set url = 'https://evil.example/' where id = $1`, [game]);
    await t.as(ana, `update games set url = 'https://evil.example/' where id = $1`, [game]);
    expect(await linkOf(game)).toBe(LINK);
  });

  it('never gives a built-in game a link, even one made by hand', async () => {
    await expect(t.admin(`update games set url = $1 where id = 'wordle'`, [LINK])).rejects.toThrow(
      /games_url_custom_only/,
    );
  });

  it('allows 10 changes a day, not counting saves that change nothing', async () => {
    const cy = await person(t, 'Cy');
    const game = await addGame(cy, 'https://a0.example/');
    await setLink(cy, game, 'https://a0.example/');
    for (let i = 1; i <= 10; i++) await setLink(cy, game, `https://a${i}.example/`);
    await expect(setLink(cy, game, 'https://b.example/')).rejects.toThrow(/changed links a lot today/);
    // Removing is still allowed, but doesn't make room for another.
    await setLink(cy, game, null);
    expect(await linkOf(game)).toBeNull();
    await expect(setLink(cy, game, 'https://b.example/')).rejects.toThrow(/changed links a lot today/);
    await t.admin(
      `update private.game_link_changes set changed_at = now() - interval '25 hours' where member_id = $1`,
      [cy],
    );
    await setLink(cy, game, 'https://b.example/');
    expect(await linkOf(game)).toBe('https://b.example/');
  });
});

describe('what stays hidden', () => {
  it('tells each person only which games they added themselves', async () => {
    const cy = await person(t, 'Cy');
    const game = await addGame(cy);
    expect(await t.as(cy, 'select game_id from my_added_games()')).toEqual([{ game_id: game }]);
    const bens = await t.as<{ game_id: string }>(ben, 'select game_id from my_added_games()');
    expect(bens.map((r) => r.game_id)).not.toContain(game);
    await expect(t.as(null, 'select * from my_added_games()')).rejects.toThrow(/permission denied/);
    await expect(t.as(ben, 'select created_by from games')).rejects.toThrow(/permission denied/);
    await expect(t.as(ben, 'select * from private.game_link_changes')).rejects.toThrow(/permission denied/);
  });
});

it('keeps games already added, without a link, when it’s applied', async () => {
  const old = await createTestDb({ before: MIGRATION });
  const cy = await person(old, 'Cy');
  await old.as(cy, `select add_my_custom_game('Chainle', 'higher', 'Chainle #', 1::smallint, 0::smallint)`);
  await old.db.exec(migrationSql(MIGRATION));
  const [game] = await old.as<{ id: string; url: null }>(cy, `select id, url from games where name = 'Chainle'`);
  expect(game!.url).toBeNull();
  await old.as(cy, 'select set_game_link($1, $2)', [game!.id, LINK]);
  expect(await old.as(cy, `select url from games where name = 'Chainle'`)).toEqual([{ url: LINK }]);
}, 30_000);
