// @vitest-environment node
// The shipped "Suggested for you" list: real games, with words and links that are
// safe to show. supabase/tests/suggestions.test.ts checks it matches the database.
import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from './builtins';
import { safeGameUrl } from './links';
import { EXAMPLE_GAMES, EXAMPLE_SUGGESTIONS, SUGGESTIONS, suggestionFor, suggestionLink } from './suggestions';

describe('SUGGESTIONS', () => {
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
    for (const s of EXAMPLE_SUGGESTIONS) {
      expect(shipped.has(s.gameId)).toBe(false);
      expect(
        EXAMPLE_GAMES.some((g) => g.id === s.gameId),
        s.gameId,
      ).toBe(true);
    }
  });

  it('suggestionFor finds shipped and example picks, and nothing else', () => {
    expect(suggestionFor('wordle')?.gameId).toBe('wordle');
    expect(suggestionFor('example-travle')?.gameId).toBe('example-travle');
    expect(suggestionFor('not-a-game')).toBeUndefined();
    expect(suggestionFor('__proto__')).toBeUndefined();
  });
});
