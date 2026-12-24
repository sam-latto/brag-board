// Hostile addresses in links people add: what the app says a link opens must be what it opens.
import { describe, expect, it } from 'vitest';
import { customGame } from './customGame';
import { checkGameLink, gameLink, linkInResult } from './links';
import { MAX_SHARE_LENGTH } from './parseShare';

describe('addresses dressed up as another site', () => {
  it.each([
    ['https://evil.example\\@chainle.io', 'evil.example'],
    ['https://evil.example/@chainle.io', 'evil.example'],
    ['https://chainle.io%2eevil.example', 'chainle.io.evil.example'],
    ['https://chainle.io。evil.example', 'chainle.io.evil.example'],
    ['https://chainle.io\u200b.evil.example', 'chainle.io.evil.example'],
    ['https://chainle.io⁄evil.example', 'chainle.xn--ioevil-qq0c.example'], // a fraction slash
    ['https://chainle.io\t\n.evil.example', 'chainle.io.evil.example'],
    ['https://chainle.io/\u202egpj.exe', 'chainle.io'],
    ['https:///evil.example', 'evil.example'],
    ['//evil.example', 'evil.example'],
  ])('%j opens the site it names', (typed, site) => {
    const checked = checkGameLink(typed);
    expect(checked).toMatchObject({ ok: true, site });
    if (!checked.ok) return;
    expect(new URL(checked.url).hostname).toBe(site);
    expect(checked.url).toMatch(/^[\x21-\x7e]+$/); // nothing invisible or right-to-left is left
  });

  it.each([
    'java\nscript:alert(1)',
    'JaVaScRiPt:alert(1)//x.example/',
    'javascript:alert(1)//.example/',
    '\u0001javascript:alert(1)',
    'vbscript:msgbox(1)',
    'blob:https://x.example/a',
    'view-source:https://x.example',
    'intent://x.example#Intent;scheme=http;end',
    'file:///etc/passwd',
    'https:\\\\user@evil.example',
    'https://x.example@',
    'https://chainle.io%00.evil.example',
    'https://\u202eoi.elniahc',
    'https://0x7f000001',
    'https://127.1',
    'https://０１２７.0.0.1',
    'https://1.0x7f',
    'https://[::ffff:127.0.0.1]',
    'http://user:pass@x.example',
  ])('refuses %j, and never opens it', (typed) => {
    expect(checkGameLink(typed).ok).toBe(false);
    expect(gameLink(game(typed))).toBeNull();
  });

  it('shows no site either when a saved address isn’t one it would accept', () => {
    // The database's check lets these through; a browser would open something else or nothing.
    for (const url of ['https://xn--a.example/', 'https://chainle.io/a/../b'])
      expect(game(url)).toMatchObject({ url: undefined, site: undefined });
  });
});

function game(url: string) {
  return customGame({ id: 'g', name: 'G', direction: 'higher', matchText: 'G #', scoreIndex: 1, puzzleIndex: 0, url });
}

it('keeps logins, referral codes and pages out of what a result fills in', () => {
  for (const [text, link] of [
    ['https://maya:secret@tiles.example/me https://ok.example/u/maya', 'https://ok.example'],
    ['HTTPS://Tiles.Example/Maya#token=abc', 'https://tiles.example'],
    ['[play](https://tiles.example/maya)', 'https://tiles.example'],
    ['<a href="https://tiles.example/?u=maya">', 'https://tiles.example'],
  ] as const)
    expect(linkInResult(text)).toEqual({ link, wasCut: true });
});

it('reads the longest hostile result quickly', () => {
  const fill = (part: string) => part.repeat(MAX_SHARE_LENGTH).slice(0, MAX_SHARE_LENGTH - 1) + 'x';
  const start = performance.now();
  for (const part of ['.', ')]', 'https://', 'https://a ', 'https://a. ', 'a-.'])
    for (const text of [fill(part), `https://a${fill(part)}`]) linkInResult(text);
  expect(performance.now() - start).toBeLessThan(500);
});
