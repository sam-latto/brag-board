// @vitest-environment node
// The shipped "Suggested for you" list must match the database's list, and its
// words and links must be safe to show.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from './builtins';
import { safeGameUrl } from './links';
import { EXAMPLE_GAMES, EXAMPLE_SUGGESTIONS, SUGGESTIONS, suggestionFor, suggestionLink } from './suggestions';

const MIGRATION = join(process.cwd(), 'supabase', 'migrations', '20261221000000_suggestions.sql');

/** The (game_id, position) rows the migration inserts into suggested_games, in position order. */
function migrationList(): string[] {
  const sql = readFileSync(MIGRATION, 'utf8');
  const block = /insert into public\.suggested_games \(game_id, position\) values([\s\S]*?);/.exec(sql);
  if (!block) throw new Error('no insert into suggested_games in the migration');
  const rows = [...block[1]!.matchAll(/\('([^']+)',\s*(\d+)\)/g)].map((m) => ({ id: m[1]!, position: Number(m[2]) }));
  return rows.sort((a, b) => a.position - b.position).map((r) => r.id);
}

describe('SUGGESTIONS', () => {
  it('matches the migration’s ids and order', () => {
    expect(SUGGESTIONS.map((s) => s.gameId)).toEqual(migrationList());
  });

  it('the migration’s positions are 0, 1, 2, … with no gaps', () => {
    const sql = readFileSync(MIGRATION, 'utf8');
    const block = /insert into public\.suggested_games \(game_id, position\) values([\s\S]*?);/.exec(sql)!;
    const positions = [...block[1]!.matchAll(/\('[^']+',\s*(\d+)\)/g)].map((m) => Number(m[1]));
    expect(positions).toEqual(positions.map((_, i) => i));
  });

  it('every game is a built-in game, listed once', () => {
    const builtins = new Set(BUILTIN_GAMES.map((g) => g.id));
    for (const s of SUGGESTIONS) expect(builtins.has(s.gameId), s.gameId).toBe(true);
    expect(new Set(SUGGESTIONS.map((s) => s.gameId)).size).toBe(SUGGESTIONS.length);
  });

  it('every line and short line is non-empty, plain text', () => {
    for (const s of [...SUGGESTIONS, ...EXAMPLE_SUGGESTIONS]) {
      expect(s.line.trim(), s.gameId).not.toBe('');
      expect(s.short.trim(), s.gameId).not.toBe('');
      expect(s.line + s.short).not.toMatch(/[<>]/);
    }
  });

  it('every link is https and passes safeGameUrl', () => {
    for (const s of [...SUGGESTIONS, ...EXAMPLE_SUGGESTIONS]) {
      if (s.url === undefined) continue;
      expect(safeGameUrl(s.url), s.gameId).not.toBeNull();
      expect(new URL(s.url).protocol).toBe('https:');
      expect(suggestionLink(s)).toBe(safeGameUrl(s.url));
    }
    for (const s of EXAMPLE_SUGGESTIONS) expect(s.url, s.gameId).toBeDefined();
  });

  it('suggestionLink refuses unsafe links', () => {
    for (const url of ['javascript:alert(1)', 'http://example.com', 'data:text/html,x', 'https://u:p@example.com']) {
      expect(suggestionLink({ gameId: 'x', line: 'x', short: 'x', url })).toBeNull();
    }
  });

  it('example picks are sample-only: never on the shipped list, each with its own game rule', () => {
    const shipped = new Set(SUGGESTIONS.map((s) => s.gameId));
    const sql = readFileSync(MIGRATION, 'utf8');
    for (const s of EXAMPLE_SUGGESTIONS) {
      expect(shipped.has(s.gameId)).toBe(false);
      expect(sql).not.toContain(s.gameId);
      expect(
        EXAMPLE_GAMES.some((g) => g.id === s.gameId),
        s.gameId,
      ).toBe(true);
    }
  });

  it('suggestionFor finds shipped and example picks, and nothing else', () => {
    expect(suggestionFor('wordle')?.gameId).toBe('wordle');
    expect(suggestionFor('example-strands')?.gameId).toBe('example-strands');
    expect(suggestionFor('not-a-game')).toBeUndefined();
    expect(suggestionFor('__proto__')).toBeUndefined();
  });
});
