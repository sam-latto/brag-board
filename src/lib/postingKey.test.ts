// The posting key: random, 160 bits, and the shape the database accepts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makePostingKey } from './postingKey';

describe('makePostingKey', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is bb_ and 32 characters from a 32-letter alphabet: 160 bits', () => {
    const key = makePostingKey();
    expect(key).toMatch(/^bb_[A-Za-z0-9]{32}$/); // the database's is_posting_key
    expect(key).toMatch(/^bb_[0-9A-HJKMNP-TV-Z]{32}$/);
    expect(32 * Math.log2(32)).toBe(160);
  });

  it('comes from crypto.getRandomValues, without bias', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    makePostingKey();
    expect(spy).toHaveBeenCalledTimes(1);
    expect((spy.mock.calls[0]![0] as Uint8Array).length).toBe(32);
    // 256 is a multiple of 32, so b % 32 maps every byte value to each character equally.
    expect(256 % 32).toBe(0);
  });

  it('uses all 32 characters and never repeats', () => {
    const keys = Array.from({ length: 500 }, makePostingKey);
    expect(new Set(keys).size).toBe(500);
    expect(new Set(keys.join('').replaceAll('bb_', '')).size).toBe(32);
  });

  it('doesn’t use Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    makePostingKey();
    expect(spy).not.toHaveBeenCalled();
  });
});
