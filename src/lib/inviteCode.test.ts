import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_GAMES } from '../games/builtins';
import { customGame } from '../games/customGame';
import { readCopiedResult } from './copiedResult';
import {
  clearJoinCode,
  inviteFromPaste,
  inviteLink,
  inviteMessage,
  normalizeInviteCode,
  readJoinCode,
  sampleInviteCode,
} from './inviteCode';

const CODE_FORMAT = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('normalizeInviteCode', () => {
  it('keeps a code that is already tidy', () => {
    expect(normalizeInviteCode('7KQ2-M9XD-4HPT')).toBe('7KQ2-M9XD-4HPT');
  });

  it.each([
    ['lower case', '7kq2-m9xd-4hpt'],
    ['no dashes', '7KQ2M9XD4HPT'],
    ['spaces instead of dashes', '7kq2 m9xd 4hpt'],
    ['surrounding whitespace and newlines', '  \n7KQ2-M9XD-4HPT\r\n '],
    ['odd separators', '7KQ2.M9XD_4HPT'],
    ['grouped differently', '7K Q2M 9XD4 HPT'],
  ])('accepts a code typed with %s', (_label, typed) => {
    expect(normalizeInviteCode(typed)).toBe('7KQ2-M9XD-4HPT');
  });

  it('turns look-alike letters into the characters codes use', () => {
    // Codes never contain I, L, O or U.
    expect(normalizeInviteCode('BOOK-CIUB-2O26')).toBe('B00K-C1VB-2026');
    expect(normalizeInviteCode('book-club-2026')).toBe('B00K-C1VB-2026');
    expect(normalizeInviteCode('LLLL-IIII-OOOO')).toBe('1111-1111-0000');
    expect(normalizeInviteCode('UUUU-uuuu-VVVV')).toBe('VVVV-VVVV-VVVV');
  });

  it('reads the code out of a whole invite link', () => {
    expect(normalizeInviteCode('https://bragboard.app/?join=7KQ2-M9XD-4HPT')).toBe('7KQ2-M9XD-4HPT');
    expect(normalizeInviteCode('https://bragboard.app/?join=7kq2-m9xd-4hpt')).toBe('7KQ2-M9XD-4HPT');
    expect(normalizeInviteCode('http://localhost:5173/?join=7KQ2%2DM9XD%2D4HPT')).toBe('7KQ2-M9XD-4HPT');
    expect(normalizeInviteCode('https://bragboard.app/?utm=x&join=7KQ2-M9XD-4HPT')).toBe('7KQ2-M9XD-4HPT');
    expect(normalizeInviteCode('  https://bragboard.app/?join=7KQ2-M9XD-4HPT  ')).toBe('7KQ2-M9XD-4HPT');
  });

  it('reads the link out of the share message it was sent in', () => {
    expect(normalizeInviteCode('Join Lunch Crew on Brag Board https://bragboard.app/?join=7KQ2-M9XD-4HPT')).toBe(
      '7KQ2-M9XD-4HPT',
    );
  });

  // Bug: only the text after the first "?" is read as a query string, so a
  // question mark in the group name (which is in the share message) or text
  // after the link makes a valid invite unreadable.
  it('reads the link even when the share message has a question mark or text after it', () => {
    expect(normalizeInviteCode('Join Who’s best? on Brag Board https://bragboard.app/?join=7KQ2-M9XD-4HPT')).toBe(
      '7KQ2-M9XD-4HPT',
    );
    expect(normalizeInviteCode('https://bragboard.app/?join=7KQ2-M9XD-4HPT Join Lunch Crew on Brag Board')).toBe(
      '7KQ2-M9XD-4HPT',
    );
  });

  it.each([
    ['empty', ''],
    ['whitespace', '   '],
    ['too short', '7KQ2-M9XD-4HP'],
    ['too long', '7KQ2-M9XD-4HPTX'],
    ['words', 'hello there'],
    ['a link without a code', 'https://bragboard.app/?text=Wordle'],
    ['an empty join', 'https://bragboard.app/?join='],
    ['markup', '<script>alert(1)</script>'],
    ['markup around a code', '<img src=x onerror=alert(1)>7KQ2-M9XD-4HPT'],
    ['SQL', "'; drop table groups; --"],
    ['emoji only', '🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩'],
    ['a very long string', 'A'.repeat(100_000)],
  ])('returns null for %s', (_label, junk) => {
    expect(normalizeInviteCode(junk)).toBeNull();
  });

  it('always returns either null or a code in the server’s format', () => {
    const inputs = [
      '7KQ2-M9XD-4HPT',
      'ilou-ILOU-ilou',
      'zzzz zzzz zzzz',
      'ß'.repeat(6),
      '１２３４５６７８９０１２',
      'x',
    ];
    for (const input of inputs) {
      const out = normalizeInviteCode(input);
      if (out !== null) expect(out).toMatch(CODE_FORMAT);
    }
  });

  it('is idempotent', () => {
    for (const input of ['7kq2 m9xd 4hpt', 'BOOK-CIUB-2O26', 'https://x.app/?join=7kq2m9xd4hpt']) {
      const once = normalizeInviteCode(input)!;
      expect(normalizeInviteCode(once)).toBe(once);
    }
  });
});

describe('readJoinCode', () => {
  it('reads ?join= from the address', () => {
    expect(readJoinCode('?join=7KQ2-M9XD-4HPT')).toBe('7KQ2-M9XD-4HPT');
    expect(readJoinCode('?text=hi&join=%207KQ2-M9XD-4HPT%20')).toBe('7KQ2-M9XD-4HPT');
  });

  it('is null when there is no code', () => {
    expect(readJoinCode('')).toBeNull();
    expect(readJoinCode('?join=')).toBeNull();
    expect(readJoinCode('?join=%20%20')).toBeNull();
    expect(readJoinCode('?text=Wordle')).toBeNull();
  });

  it('caps the length of whatever is in the link', () => {
    expect(readJoinCode(`?join=${'A'.repeat(10_000)}`)).toHaveLength(40);
  });

  it('returns hostile text unchanged, as a plain string (the screen renders it as text)', () => {
    const evil = '<img src=x onerror=alert(1)>';
    expect(readJoinCode(`?join=${encodeURIComponent(evil)}`)).toBe(evil);
    expect(normalizeInviteCode(evil)).toBeNull();
  });
});

describe('inviteLink', () => {
  it('builds a link that reads back to the same code', () => {
    const link = inviteLink('7KQ2-M9XD-4HPT', 'https://bragboard.app');
    expect(link).toBe('https://bragboard.app/?join=7KQ2-M9XD-4HPT');
    expect(readJoinCode(new URL(link).search)).toBe('7KQ2-M9XD-4HPT');
    expect(normalizeInviteCode(link)).toBe('7KQ2-M9XD-4HPT');
  });

  it('defaults to the current origin', () => {
    expect(inviteLink('7KQ2-M9XD-4HPT')).toBe(`${window.location.origin}/?join=7KQ2-M9XD-4HPT`);
  });

  it('escapes anything odd in the code', () => {
    const link = inviteLink('A&text=evil#x');
    expect(new URL(link).searchParams.get('join')).toBe('A&text=evil#x');
    expect(new URL(link).searchParams.get('text')).toBeNull();
  });
});

describe('inviteMessage', () => {
  it('names the group and says what the app is', () => {
    const message = inviteMessage('Lunch Crew');
    expect(message).toContain('Join Lunch Crew on Brag Board!');
    expect(message).toContain('leaderboard for friends who play daily phone games');
  });

  it('can be pasted whole, with its link, to join', () => {
    const pasted = `${inviteMessage('Who’s best?')} ${inviteLink('7KQ2-M9XD-4HPT')}`;
    expect(inviteFromPaste(pasted)).toBe('7KQ2-M9XD-4HPT');
  });

  it.each(['?join=AAAA-BBBB-CCCC', '?join=x', '&join=AAAA-BBBB-CCCC'])(
    'joins with the link’s code when the group is named %s',
    (name) => {
      const pasted = `${inviteMessage(name)}\n${inviteLink('7KQ2-M9XD-4HPT')}`;
      expect(inviteFromPaste(pasted)).toBe('7KQ2-M9XD-4HPT');
      // The Join a group box drops line breaks.
      expect(normalizeInviteCode(pasted.replace(/\n/g, ''))).toBe('7KQ2-M9XD-4HPT');
    },
  );

  // It names real games, and the code has digits. "+ Post" reads the clipboard,
  // so a copied invite must not be filled in as a score.
  it.each([' ', '\n'])('isn’t taken for a game result when copied (link after %j)', async (separator) => {
    const copied = `${inviteMessage('Lunch Crew')}${separator}${inviteLink('7KQ2-M9XD-4HPT')}`;
    const wordleLike = customGame({
      id: 'wordle-like',
      name: 'Wordle Unlimited',
      direction: 'lower',
      matchText: 'Wordle',
      scoreIndex: 0,
      puzzleIndex: null,
    });
    vi.stubGlobal('navigator', { clipboard: { readText: () => Promise.resolve(copied) } });
    expect(await readCopiedResult([...BUILTIN_GAMES, wordleLike])).toBe('');
  });
});

describe('clearJoinCode', () => {
  it('removes only ?join= from the address', () => {
    window.history.replaceState(null, '', '/?join=7KQ2-M9XD-4HPT&keep=1#top');
    clearJoinCode();
    expect(window.location.search).toBe('?keep=1');
    expect(window.location.hash).toBe('#top');
  });
});

describe('sampleInviteCode', () => {
  it('makes codes in the server’s format that survive normalizing', () => {
    for (let i = 0; i < 200; i++) {
      const code = sampleInviteCode();
      expect(code).toMatch(CODE_FORMAT);
      expect(normalizeInviteCode(code)).toBe(code);
    }
  });

  it('does not repeat', () => {
    const codes = new Set(Array.from({ length: 1000 }, () => sampleInviteCode()));
    expect(codes.size).toBe(1000);
  });
});

describe('inviteFromPaste', () => {
  it('finds a code on its own or in an invite link', () => {
    expect(inviteFromPaste(' 7kq2 m9xd 4hpt\n')).toBe('7KQ2-M9XD-4HPT');
    expect(inviteFromPaste('7KQ2M9XD4HPT')).toBe('7KQ2-M9XD-4HPT');
    expect(inviteFromPaste('Join Lunch Crew on Brag Board https://x.app/?join=7KQ2-M9XD-4HPT')).toBe('7KQ2-M9XD-4HPT');
  });

  it('ignores other text that happens to have 12 letters and digits', () => {
    expect(inviteFromPaste('Wordle 1,642 3/6')).toBeNull();
    expect(inviteFromPaste('see you at lunch')).toBeNull();
    expect(inviteFromPaste('')).toBeNull();
  });
});

describe('inviteFromPaste edge cases', () => {
  it('fixes look-alike letters and Windows line endings', () => {
    expect(inviteFromPaste('7kq2-m9xd-4hpt\r\n')).toBe('7KQ2-M9XD-4HPT');
    expect(inviteFromPaste('7KQ2-M9XD-4HPO')).toBe('7KQ2-M9XD-4HP0');
  });

  it('takes only the code from a link on any site, never the site', () => {
    expect(inviteFromPaste('https://evil.example/path?x=1&join=7KQ2-M9XD-4HPT#frag')).toBe('7KQ2-M9XD-4HPT');
    expect(inviteFromPaste('https://x.app/?join=7KQ2%2DM9XD%2D4HPT')).toBe('7KQ2-M9XD-4HPT');
  });

  it('turns down a code inside chat text, a wrong length, or a broken link', () => {
    expect(inviteFromPaste('my code is 7KQ2-M9XD-4HPT')).toBeNull();
    expect(inviteFromPaste('7KQ2-M9XD-4HPTX')).toBeNull();
    expect(inviteFromPaste('7KQ2-M9XD')).toBeNull();
    expect(inviteFromPaste('https://x.app/?join=')).toBeNull();
    expect(inviteFromPaste('https://x.app/?join=%E0%A4%A')).toBeNull();
    expect(inviteFromPaste('https://x.app/?join=<script>alert(1)</script>')).toBeNull();
    expect(inviteFromPaste('   \n\t ')).toBeNull();
  });
});
