import { afterEach, describe, expect, it } from 'vitest';
import { MAX_SHARE_LENGTH, parseShare } from '../games/parseShare';
import { clearIncomingShare, readIncomingShare } from './incomingShare';

describe('readIncomingShare', () => {
  it('returns null when nothing was shared', () => {
    expect(readIncomingShare('')).toBeNull();
    expect(readIncomingShare('?foo=bar')).toBeNull();
    expect(readIncomingShare('?text=%20%20&title=')).toBeNull();
  });

  it('reads text from the share target', () => {
    const search = '?text=' + encodeURIComponent('Wordle 2,007 4/6\n\n🟩🟩🟩🟩🟩');
    expect(readIncomingShare(search)).toBe('Wordle 2,007 4/6\n\n🟩🟩🟩🟩🟩');
  });

  it('joins title, text and url in that order, skipping blanks', () => {
    const search = '?url=https%3A%2F%2Fpaintswirl.com%2F&text=PaintSwirl+%2321+%E2%80%94+167%2F300&title=';
    expect(readIncomingShare(search)).toBe('PaintSwirl #21 — 167/300\nhttps://paintswirl.com/');
  });

  it('drops a title that repeats the text', () => {
    expect(readIncomingShare('?title=Krillion&text=Krillion')).toBe('Krillion');
  });

  it('works with or without the leading ?', () => {
    expect(readIncomingShare('text=hi')).toBe('hi');
  });

  it('caps the length of very long shares', () => {
    const search = '?text=' + 'a'.repeat(MAX_SHARE_LENGTH * 5);
    expect(readIncomingShare(search)?.length).toBe(MAX_SHARE_LENGTH);
  });

  it('passes HTML and script-like text through unchanged, as plain data', () => {
    const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    expect(readIncomingShare('?text=' + encodeURIComponent(evil))).toBe(evil);
    // It is not a result, so it can never be posted.
    expect(parseShare(evil).ok).toBe(false);
  });

  it('treats a javascript: url as text, not a link', () => {
    expect(readIncomingShare('?url=javascript%3Aalert(1)')).toBe('javascript:alert(1)');
  });

  it('ignores duplicate keys beyond the first', () => {
    expect(readIncomingShare('?text=one&text=two')).toBe('one');
  });

  it('handles malformed percent encoding without throwing', () => {
    expect(() => readIncomingShare('?text=%E0%A4%A')).not.toThrow();
  });
});

describe('clearIncomingShare', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('removes the shared fields from the address and keeps others', () => {
    window.history.replaceState(null, '', '/?title=a&text=b&url=c&keep=1#x');
    clearIncomingShare();
    expect(window.location.search).toBe('?keep=1');
    expect(window.location.hash).toBe('#x');
  });
});
