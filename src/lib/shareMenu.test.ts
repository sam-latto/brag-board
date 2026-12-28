import { beforeEach, expect, it } from 'vitest';
import { initial } from './initial';
import { isHintPaused, saveNotNow } from './shareMenu';

beforeEach(() => localStorage.clear());

it('pauses the hint only for the account that said “Not now”', () => {
  saveNotNow('ana', 'start');
  expect(isHintPaused('ana')).toBe(true);
  expect(isHintPaused('ben')).toBe(false);
});

it('keeps an emoji whole as an initial', () => {
  expect(initial('😀Zoe')).toBe('😀');
  expect(initial('zoe')).toBe('Z');
  expect(initial('')).toBe('');
});
