import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILTIN_GAMES } from '../games/builtins';
import { customGame } from '../games/customGame';
import { MAX_SHARE_LENGTH } from '../games/parseShare';
import { canReadClipboard, readClipboardText, readCopiedResult } from './copiedResult';

const FIXTURE_DIR = join(process.cwd(), 'fixtures', 'shares');
const fixtures = readdirSync(FIXTURE_DIR).filter((f) => f.endsWith('.txt'));
const fixture = (name: string) => readFileSync(join(FIXTURE_DIR, name), 'utf8');

function clipboardWith(readText: () => Promise<string>) {
  const spy = vi.fn(readText);
  Object.defineProperty(navigator, 'clipboard', { value: { readText: spy }, configurable: true });
  return spy;
}
const copied = (text: string) => clipboardWith(() => Promise.resolve(text));

beforeEach(() => {
  // Fixtures carry dates around Dec 17, 2026; pin the clock so the test doesn't age.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 17, 12));
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('readCopiedResult', () => {
  it('has a fixture for every built-in game', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(BUILTIN_GAMES.length);
  });

  it.each(fixtures)('accepts the real shared result %s', async (name) => {
    const text = fixture(name);
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe(text);
  });

  it.each(['my password is hunter2', 'example.com/78', 'karman.day/hunter2', 'karman.day/78 see you at 7'])(
    'drops a Karman result with “%s” copied after it',
    async (note) => {
      copied(`${fixture('karman-16-mi.txt').trim()}\n${note}`);
      await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
    },
  );

  it('accepts a result with Windows line endings and surrounding blank lines', async () => {
    const text = '\r\n\r\n' + fixture('wordle-6-hard.txt').replace(/\n/g, '\r\n') + '\r\n  ';
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe(text);
  });

  it.each([
    ['a password', 'hunter2-correct-horse'],
    ['a chat message', 'see you at 7 tonight?'],
    ['a URL', 'https://example.com/reset?token=abc123'],
    ['an empty clipboard', ''],
    ['only whitespace', '   \n\t  '],
    ['a garbled Wordle', 'Wordle ?/6'],
    ['a game name with no score', 'Krillion #155'],
  ])('returns an empty string for %s', async (_label, text) => {
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('returns an empty string for a result longer than the limit', async () => {
    const text = fixture('krillion-295.txt') + 'x'.repeat(MAX_SHARE_LENGTH);
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('accepts a result exactly at the limit', async () => {
    const base = fixture('krillion-295.txt');
    const text = base + ' '.repeat(MAX_SHARE_LENGTH - base.length);
    expect(text.length).toBe(MAX_SHARE_LENGTH);
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe(text);
  });

  it('returns an empty string when there is no clipboard API', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('returns an empty string when the clipboard has no readText', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: {}, configurable: true });
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('returns an empty string when the person declines the paste', async () => {
    clipboardWith(() => Promise.reject(new DOMException('Denied', 'NotAllowedError')));
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('returns an empty string when readText throws synchronously', async () => {
    clipboardWith(() => {
      throw new Error('boom');
    });
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('returns an empty string when the clipboard hands back a non-string', async () => {
    clipboardWith(() => Promise.resolve(undefined as unknown as string));
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('reads the clipboard once per call', async () => {
    const spy = copied(fixture('krillion-295.txt'));
    await readCopiedResult(BUILTIN_GAMES);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('only recognizes the games it is given', async () => {
    copied('Quordle #1,042 score 37');
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
    const quordle = customGame({
      id: 'quordle',
      name: 'Quordle',
      direction: 'lower',
      matchText: 'Quordle #',
      scoreIndex: 1,
      puzzleIndex: 0,
    });
    await expect(readCopiedResult([...BUILTIN_GAMES, quordle])).resolves.toBe('Quordle #1,042 score 37');
  });

  it('leaves out a result with markup copied after it (only the sheet’s own Paste takes extra text)', async () => {
    const text = fixture('paintswirl-167.txt') + '\n<img src=x onerror="alert(1)"><script>alert(2)</script>';
    copied(text);
    await expect(readCopiedResult(BUILTIN_GAMES)).resolves.toBe('');
  });

  it('gives up with an empty string when the paste prompt never answers', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    clipboardWith(() => new Promise<string>(() => {}));
    const pending = readCopiedResult(BUILTIN_GAMES);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toBe('');
  });
});

describe('readClipboardText and canReadClipboard', () => {
  it('reports whether the clipboard can be read', () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    expect(canReadClipboard()).toBe(false);
    Object.defineProperty(navigator, 'clipboard', { value: { readText: 'nope' }, configurable: true });
    expect(canReadClipboard()).toBe(false);
    copied('x');
    expect(canReadClipboard()).toBe(true);
  });

  it('returns any copied text as is (only used for the explicit Paste button)', async () => {
    copied('anything at all');
    await expect(readClipboardText()).resolves.toBe('anything at all');
  });

  it('returns an empty string when the person declines', async () => {
    clipboardWith(() => Promise.reject(new DOMException('Denied', 'NotAllowedError')));
    await expect(readClipboardText()).resolves.toBe('');
  });
});

describe('readCopiedResult with other text copied alongside', () => {
  const RESULT = 'PaintSwirl #21 — 250/300\n🟩 90   🟥 80   🟨 80\nhttps://paintswirl.com/';
  const read = async (text: string) => {
    Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => text }, configurable: true });
    try {
      return await readCopiedResult(BUILTIN_GAMES);
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  };

  it('leaves out a result with a message above it', async () => {
    expect(await read(`my password is hunter2\n${RESULT}`)).toBe('');
  });

  it('leaves out a result with a note below it', async () => {
    expect(await read(`PaintSwirl #21 — 250/300\nbank pin 4821, card 4111`)).toBe('');
    expect(await read(`${RESULT}\nsee you at lunch`)).toBe('');
  });

  it('still fills in a result on its own, link included', async () => {
    expect(await read(RESULT)).toBe(RESULT);
  });
});
