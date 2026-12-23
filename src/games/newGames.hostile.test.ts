// @vitest-environment node
// Connections, Strands, Jinxed and Karman readers against hostile text within the
// length limit: they must stay fast, and never let pasted text into the score shown.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_SHARE_LENGTH, parseShare } from './parseShare';

const fixture = (name: string) => readFileSync(`fixtures/shares/${name}.txt`, 'utf8').trim();
const FIXTURES = [
  ['connections', 'connections-1-mistake'],
  ['strands', 'strands-no-hints'],
  ['jinxed', 'jinxed-32000'],
  ['karman', 'karman-16-mi'],
] as const;
const EVIL = '<img src=x onerror=alert(1)><script>alert(2)</script>';

/** `start`, then `unit` repeated up to the length limit, then `end`. */
function fill(start: string, unit: string, end = '') {
  const room = MAX_SHARE_LENGTH - start.length - end.length;
  return start + unit.repeat(Math.floor(room / unit.length)) + end;
}

describe('text made to slow the readers down', () => {
  it.each([
    ['Connections, then spaces', fill('Connections', ' ', 'x')],
    ['Connections, then newlines', fill('Connections', '\n', 'Puzzle')],
    ['many Connections headers', fill('', 'Connections Puzzle #1291\n')],
    ['Connections, then endless mistakes', fill('Connections\nPuzzle #1291\n', '🟨🟪🟪🟪\n')],
    ['Connections, then one endless row', fill('Connections\nPuzzle #1291\n', '🟨')],
    ['Strands, then newlines', fill('Strands #1025', '\n', '💡')],
    ['Strands, then spaces', fill('Strands #1025', ' ', 'x')],
    ['Strands, then blank lines with spaces', fill('Strands #1025', '\n ', '💡')],
    ['many Strands headers', fill('', 'Strands #1025\n')],
    ['Strands, then endless hints', fill('Strands #1025\n“x”\n', '💡💡💡💡\n')],
    ['Jinxed, then spaces', fill('Jinxed Daily Brew', ' ', 'x')],
    ['Jinxed, then digits', fill('Jinxed Daily Brew #57: ', '9', ' pts')],
    ['Jinxed, then commas', fill('Jinxed Daily Brew #57: 1', ',', ' pts')],
    ['many Jinxed headers', fill('', 'Jinxed Daily Brew #57: 1 ')],
    ['Karman, then endless guesses', fill('KÁRMÁN #78 · 16 mi\n', '🚀\uFE0F')],
    ['Karman, then almost-complete rows', fill('KÁRMÁN #78 · 16 mi\n', '🚀🚀🚀🚀🚀🚀\n')],
    ['Karman, then spaces', fill('KÁRMÁN #78 · 16 mi\n', ' ', 'x')],
    ['many separate accents', fill('KA', '\u0301', 'RMÁN #78')],
  ])('%s', (_name, text) => {
    expect(text.length).toBeGreaterThan(MAX_SHARE_LENGTH - 60);
    expect(text.length).toBeLessThanOrEqual(MAX_SHARE_LENGTH);
    parseShare(text); // warm up
    const start = performance.now();
    parseShare(text);
    expect(performance.now() - start).toBeLessThan(100);
  });
});

describe.each(FIXTURES)('%s with markup around it', (gameId, name) => {
  it.each([
    ['above and below', (t: string) => `${EVIL}\n${t}\n${EVIL}`],
    ['before the header', (t: string) => `${EVIL} ${t}`],
  ])('%s: the score is still only the score', (_where, wrap) => {
    const text = wrap(fixture(name));
    const plain = parseShare(fixture(name));
    const outcome = parseShare(text);
    if (!plain.ok || !outcome.ok) throw new Error('expected a result');
    expect(outcome.result).toEqual(plain.result);
    expect(outcome.result.gameId).toBe(gameId);
    expect(outcome.text).toBe(text); // kept as pasted; the screens show it as text
  });
});

describe('markup in place of a score or puzzle number', () => {
  it.each([
    `Connections\nPuzzle #${EVIL}\n🟨🟨🟨🟨\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪`,
    `Strands #${EVIL}\n“x”\n🔵🟡🔵🔵`,
    `Jinxed Daily Brew #57: ${EVIL} points`,
    `KÁRMÁN #78 · ${EVIL} mi`,
  ])('is not a result', (text) => {
    expect(parseShare(text)).toEqual({ ok: false, reason: 'unrecognized' });
  });

  it('a Strands theme of markup is skipped', () => {
    const outcome = parseShare(`Strands #1025\n${EVIL}\n💡🔵🟡🔵`);
    expect(outcome).toMatchObject({ ok: true, result: { puzzleId: '1025', value: 1, display: { main: '1' } } });
  });
});
