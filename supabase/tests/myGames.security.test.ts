// @vitest-environment node
// My games, from the outside: other people's rows, posts that never saved,
// saving half a game, and getting round the daily limit.
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, type TestDb } from './harness';

let t: TestDb;
let ana: string;
let ben: string; // shares a group with Ana

async function person(name: string) {
  const id = await t.createUser();
  await t.as(id, 'insert into profiles (id, display_name) values ($1, $2)', [id, name]);
  return id;
}

const postAs = (caller: string, member: string, game: string, puzzle: string, day = 'current_date') =>
  t.as(
    caller,
    `insert into posts (member_id, game_id, puzzle_id, day, value, text) values ($1, $2, $3, ${day}, 300, 'x')`,
    [member, game, puzzle],
  );

const saved = async (who: string) =>
  (await t.admin<{ game_id: string }>('select game_id from my_games where member_id = $1 order by 1', [who])).map(
    (r) => r.game_id,
  );

const addMine = (who: string | null, name: string, { match = `${name} #`, score = 1, puzzle = 0 } = {}) =>
  t.as<{ id: string }>(who, 'select add_my_custom_game($1, $2, $3, $4, $5) as id', [
    name,
    'higher',
    match,
    score,
    puzzle,
  ]);

const libraryHas = async (name: string) => (await t.admin('select 1 from games where name = $1', [name])).length > 0;

beforeAll(async () => {
  t = await createTestDb();
  ana = await person('Ana');
  ben = await person('Ben');
  await t.as(ana, 'select create_group($1, $2)', ['Lunch', ['krillion']]);
  const [group] = await t.admin<{ invite_code: string }>('select invite_code from groups');
  await t.as(ben, 'select join_group($1)', [group!.invite_code]);
}, 30_000);

describe('other people’s rows', () => {
  it('stay hidden when asked for by member, and through a join', async () => {
    await t.as(ana, `insert into my_games (game_id) values ('contexto')`);
    expect(await t.as(ben, 'select * from my_games where member_id = $1', [ana])).toEqual([]);
    expect(
      await t.as(ben, 'select p.display_name from profiles p join my_games m on m.member_id = p.id where p.id <> $1', [
        ben,
      ]),
    ).toEqual([]);
  });

  it('can’t be found by trying to add the same row, or emptied', async () => {
    // Taken or not, the answer is the same.
    for (const game of ['contexto', 'wordle']) {
      await expect(
        t.as(ben, 'insert into my_games (member_id, game_id) values ($1, $2) on conflict do nothing', [ana, game]),
      ).rejects.toThrow(/row-level security/);
    }
    await expect(t.as(ben, 'truncate my_games')).rejects.toThrow(/permission denied/);
  });

  it('aren’t touched by a post made in someone else’s name', async () => {
    const before = await saved(ana);
    await expect(postAs(ben, ana, 'farflung', '1')).rejects.toThrow(/row-level security|permission denied/);
    expect(await saved(ana)).toEqual(before);
  });

  it('go when the account goes', async () => {
    const gone = await person('Gone');
    await t.as(gone, `insert into my_games (game_id) values ('wordle')`);
    await t.admin('delete from profiles where id = $1', [gone]);
    expect(await saved(gone)).toEqual([]);
  });
});

describe('adding a library game', () => {
  it('works twice, the way the app sends it', async () => {
    const cy = await person('Cy');
    // What upsert(..., { ignoreDuplicates: true }) runs.
    const upsert = `insert into my_games (member_id, game_id) values ($1, 'krillion')
      on conflict (member_id, game_id) do nothing`;
    await t.as(cy, upsert, [cy]);
    await t.as(cy, upsert, [cy]);
    expect(await saved(cy)).toEqual(['krillion']);
  });

  it('can’t choose when it was added', async () => {
    await expect(t.as(ben, `insert into my_games (game_id, added_at) values ('wordle', '2000-01-01')`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('the trigger on posts', () => {
  it('saves nothing for a post that’s refused, and keeps the game after the post is deleted', async () => {
    const dot = await person('Dot');
    await expect(postAs(dot, dot, 'krillion', '1', 'current_date - 30')).rejects.toThrow();
    expect(await saved(dot)).toEqual([]);

    await postAs(dot, dot, 'krillion', '1');
    await t.admin('delete from posts where member_id = $1', [dot]);
    expect(await t.admin('select 1 from posts where member_id = $1', [dot])).toEqual([]);
    expect(await saved(dot)).toEqual(['krillion']);
  });

  it('can’t be called directly', async () => {
    await expect(t.as(ben, 'select private.remember_posted_game()')).rejects.toThrow(/permission denied/);
  });
});

describe('add_my_custom_game', () => {
  it('leaves nothing in the library if saving to My games fails', async () => {
    await t.db.exec(`
      create function private.refuse() returns trigger language plpgsql as
        $$ begin raise exception 'refused'; end $$;
      create trigger refuse before insert on public.my_games for each row execute function private.refuse();
    `);
    try {
      await expect(addMine(ben, 'Half Done')).rejects.toThrow(/refused/);
    } finally {
      await t.db.exec('drop trigger refuse on public.my_games; drop function private.refuse();');
    }
    expect(await libraryHas('Half Done')).toBe(false);
    expect((await addMine(ben, 'Half Done'))[0]!.id).toBeTruthy();
  });

  it('runs with the caller’s own rights', async () => {
    expect(await t.admin(`select prosecdef from pg_proc where proname = 'add_my_custom_game'`)).toEqual([
      { prosecdef: false },
    ]);
  });

  it.each([
    ['a hidden character in the name', 'Word\u200ble', {}],
    ['a name that’s too long', 'x'.repeat(41), {}],
    ['match text that’s too short', 'Short Match', { match: 'a' }],
    ['a line break in the match text', 'Broken Match', { match: 'ab\ncd' }],
    ['a score number out of range', 'Big Index', { score: 200 }],
    ['the score as the puzzle number', 'Same Index', { score: 1, puzzle: 1 }],
  ])('refuses %s, saving nothing', async (_what, name, rule) => {
    const before = await saved(ben);
    await expect(addMine(ben, name, rule)).rejects.toThrow();
    expect(await libraryHas(name)).toBe(false);
    expect(await saved(ben)).toEqual(before);
  });

  it('shares the daily limit with games added to a group, and saves nothing over it', async () => {
    const eve = await person('Eve');
    for (let i = 0; i < 10; i++) {
      const name = `Eve Game ${String.fromCharCode(65 + i)}`;
      if (i % 2) await addMine(eve, name);
      else await t.as(eve, `select add_custom_game(null, $1, 'higher', $2, 1::smallint, 0::smallint)`, [name, name]);
    }
    const before = await saved(eve);
    expect(before).toHaveLength(5);
    await expect(addMine(eve, 'Eve Game Z')).rejects.toThrow(/up to 10 new games a day/);
    expect(await libraryHas('Eve Game Z')).toBe(false);
    expect(await saved(eve)).toEqual(before);
    // Library games aren't new, so they can still be added.
    await t.as(eve, `insert into my_games (game_id) values ('wordle')`);
    expect(await saved(eve)).toContain('wordle');
  });
});
