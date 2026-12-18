import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from './builtins';
import { gameLink, safeGameUrl } from './links';

describe('safeGameUrl', () => {
  it('keeps plain https links', () => {
    expect(safeGameUrl('https://contexto.me')).toBe('https://contexto.me/');
    expect(safeGameUrl('https://www.nytimes.com/games/wordle')).toBe('https://www.nytimes.com/games/wordle');
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    ' javascript:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'http://example.com',
    'ftp://example.com',
    'file:///etc/passwd',
    '//example.com',
    '/games/wordle',
    'example.com',
    'https://user:pass@example.com',
    'https://',
    '',
    `https://example.com/${'a'.repeat(400)}`,
  ])('refuses %j', (url) => {
    expect(safeGameUrl(url)).toBeNull();
  });

  it('refuses a missing link', () => {
    expect(safeGameUrl(undefined)).toBeNull();
    expect(safeGameUrl(null)).toBeNull();
  });
});

describe('built-in game links', () => {
  it.each(BUILTIN_GAMES.map((g) => [g.name, g] as const))('%s has a safe https link', (_name, game) => {
    expect(gameLink(game)).toMatch(/^https:\/\//);
  });
});
