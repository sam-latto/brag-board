import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Placement } from '../ranking/rank';
import { isWinner, PlaceBadge } from './Score';

const MEDALS = /[\u{1F947}\u{1F948}\u{1F949}\u{1F3C5}\u{1F3C6}]/u;

function badge(placement: Placement) {
  const { container } = render(<PlaceBadge placement={placement} />);
  return container.firstElementChild as HTMLElement;
}

describe('PlaceBadge', () => {
  it('writes out 1st with a podium class and no medal emoji', () => {
    const el = badge({ place: 1, tied: false, failed: false });
    expect(el.textContent).toBe('1st');
    expect(el).toHaveClass('pl', 'podium');
    expect(el.textContent).not.toMatch(MEDALS);
  });

  it('marks a tie as T2nd and tells screen readers it is tied', () => {
    const el = badge({ place: 2, tied: true, failed: false });
    expect(el.textContent).toBe('T2nd (tied)');
    expect(el.querySelector('.sr')?.textContent).toBe(' (tied)');
    expect(el).toHaveClass('pl', 'podium');
  });

  it('writes 4th fail, with fail in its own span and no podium class or emoji', () => {
    const el = badge({ place: 4, tied: false, failed: true });
    expect(el.textContent).toBe('4th fail');
    expect(el.querySelector('span.fw')?.textContent).toBe('fail');
    expect(el.className).toBe('pl');
    expect(el.textContent).not.toMatch(MEDALS);
  });

  it('a fail in 2nd place (only one finisher) is not styled as podium', () => {
    const el = badge({ place: 2, tied: true, failed: true });
    expect(el.className).toBe('pl');
    expect(el.textContent).toBe('T2nd (tied) fail');
  });

  it('places below the podium have no podium class', () => {
    expect(badge({ place: 5, tied: false, failed: false }).className).toBe('pl');
  });
});

describe('isWinner', () => {
  it.each<[string, Placement, boolean]>([
    ['1st', { place: 1, tied: false, failed: false }, true],
    ['tied 1st', { place: 1, tied: true, failed: false }, true],
    ['failed in 1st (everyone failed)', { place: 1, tied: true, failed: true }, false],
    ['failed below finishers', { place: 3, tied: false, failed: true }, false],
    ['2nd', { place: 2, tied: false, failed: false }, false],
  ])('%s -> %s', (_label, placement, expected) => {
    expect(isWinner(placement)).toBe(expected);
  });
});
