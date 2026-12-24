// Links people add for games they added, and what's read from their results.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addedGameLink, checkGameLink, linkInResult, shortSite, shownLink } from './links';

const urlOf = (typed: string) => {
  const checked = checkGameLink(typed);
  return checked.ok ? checked.url : checked.error;
};

describe('checkGameLink', () => {
  it.each([
    ['https://chainle.io', 'https://chainle.io/', 'chainle.io'],
    ['  Chainle.IO ', 'https://chainle.io/', 'chainle.io'],
    ['www.nytimes.com/games/wordle', 'https://www.nytimes.com/games/wordle', 'nytimes.com'],
    ['https://chainle.io:443/a?b=1#c', 'https://chainle.io/a?b=1#c', 'chainle.io'],
    ['https://chainle.io/a b/it’s|"x"', 'https://chainle.io/a%20b/it%E2%80%99s%7C%22x%22', 'chainle.io'],
    ["https://chainle.io/it's", 'https://chainle.io/it%27s', 'chainle.io'],
    ['https://chаinle.io', 'https://xn--chinle-4nf.io/', 'xn--chinle-4nf.io'], // a Cyrillic "а" shows itself
    ['www.io', 'https://www.io/', 'www.io'],
  ])('%s', (typed, url, site) => {
    expect(checkGameLink(typed)).toEqual({ ok: true, url, site });
    expect(addedGameLink(url)).toEqual({ url, site }); // and it's shown once saved
  });

  it.each([
    'chainle',
    'not a link',
    'javascript:alert(1)',
    'javascript://chainle.io/%0aalert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ftp://chainle.io',
    'mailto:me@chainle.io',
    'https://chainle.io@evil.example',
    'https://user:pass@evil.example',
    'https://chainle.io:8443',
    'https://127.0.0.1',
    'https://2130706433',
    'https://[::1]',
    'localhost',
    'http://localhost',
    'https://chainle.io.',
    'https://-bad.example',
  ])('refuses %s', (typed) => {
    expect(urlOf(typed)).toBe('That link won’t work here. It should look like https://chainle.io.');
    expect(addedGameLink(typed)).toBeNull();
  });

  it('says how to fix http:// and an address that’s too long', () => {
    expect(urlOf('http://tiles.example/play')).toBe('Links have to start with https://. Try https://tiles.example.');
    expect(urlOf(`https://chainle.io/${'a'.repeat(300)}`)).toBe('That link is too long. Try the game’s main page.');
    expect(urlOf(`https://chainle.io/${'é'.repeat(60)}`)).toBe('That link is too long. Try the game’s main page.');
  });

  it('answers quickly on hostile text', () => {
    const start = performance.now();
    for (const text of ['a-'.repeat(150), `https://${'a.'.repeat(140)}!`, `https://${'a'.repeat(280)}`])
      checkGameLink(text);
    linkInResult('https://'.repeat(1000));
    linkInResult(`https://a${'.'.repeat(5000)}`);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe('linkInResult', () => {
  it.each([
    ['Chainle #126 · 2,953 🔗\nBeat 35% of players\nhttps://chainle.io', 'https://chainle.io', false],
    ['Tiles 5 (https://tiles.example/).', 'https://tiles.example', false],
    ['Tiles 5\nhttps://tiles.example/r/7k20?ref=maya', 'https://tiles.example', true],
    ['Tiles 5\nhttps://tiles.example?ref=maya', 'https://tiles.example', true],
    // Symbols touching the address aren't part of the site.
    ['Tiles 5 https://tiles.example🔗', 'https://tiles.example', false],
    ['“https://tiles.example”', 'https://tiles.example', false],
    ['https://tiles.example—go', 'https://tiles.example', false],
    [`https://tiles.example/s?d=${'x'.repeat(400)}`, 'https://tiles.example', true],
    ['http://old.example https://10.0.0.1 https://ok.example', 'https://ok.example', false],
  ])('%j', (text, link, wasCut) => {
    expect(linkInResult(text)).toEqual({ link, wasCut });
  });

  it('finds none when there’s no usable address', () => {
    for (const text of [
      'Tiles 5',
      'chainle.io',
      'http://chainle.io',
      'https://',
      'https://my.spaß.de',
      'https://my.app🎮.example',
      'https://chainle.io。evil.example',
      'https://chainle.io\u200b.evil.example',
    ])
      expect(linkInResult(text)).toBeNull();
  });

  it('never keeps more than the site from a real result', () => {
    const dir = join(process.cwd(), 'fixtures', 'shares');
    let found = 0;
    for (const file of readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) {
      const link = linkInResult(readFileSync(join(file.parentPath, file.name), 'utf8'));
      if (!link) continue;
      found += 1;
      expect(link.link).toMatch(/^https:\/\/[a-z0-9.-]+$/);
    }
    expect(found).toBeGreaterThan(0);
  });
});

it('shows a bare site without its slash, and cuts a long site at the start', () => {
  expect(shownLink('https://chainle.io/')).toBe('https://chainle.io');
  expect(shownLink('https://chainle.io/play/')).toBe('https://chainle.io/play/');
  expect(shortSite('chainle.io', 16)).toBe('chainle.io');
  expect(shortSite('chainle.io.evil.example', 16)).toBe('…io.evil.example');
  expect(shortSite('notpaintswirl.game', 16)).toBe('notpaintswirl.game'); // never "…paintswirl.game"
  expect(shortSite('play.xn--pintswirl-f7a.game', 16)).toBe('…xn--pintswirl-f7a.game');
});
