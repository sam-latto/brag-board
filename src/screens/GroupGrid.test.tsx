import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parseShare } from '../games/parseShare';
import { sampleState, wordleNumber } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState, Post } from '../data/types';
import type { CustomGameRule } from '../games/customGame';
import { addDays, localDay } from '../lib/dates';
import { GroupGrid } from './GroupGrid';

const TODAY = localDay();
const noop = () => {};

function post(memberId: string, text: string): Post {
  const outcome = parseShare(text);
  if (!outcome.ok) throw new Error(`did not parse: ${text}`);
  return {
    id: `${memberId}-${outcome.result.gameId}`,
    memberId,
    day: TODAY,
    postedAt: new Date().toISOString(),
    text: outcome.text,
    result: outcome.result,
  };
}

const wordle = (guesses: number | 'X') => `Wordle ${wordleNumber(TODAY).toLocaleString('en-US')} ${guesses}/6`;

/** Lunch Crew (Maya, Jonas, Priya, Leo, Ana) with only the given posts for today. */
function stateWith(posts: Post[]): AppState {
  return { ...sampleState(TODAY), posts };
}

function renderGrid(state: AppState, onPost: () => void = noop) {
  const group = state.groups.find((g) => g.id === 'lunch-crew');
  if (!group) throw new Error('no lunch crew');
  return render(
    <StoreProvider initialState={state}>
      <GroupGrid
        group={group}
        day={TODAY}
        today={TODAY}
        onDayChange={noop}
        onGroupChange={noop}
        onOpenGame={noop}
        onOpenProfile={noop}
        onOpenGroupSettings={noop}
        onOpenHistory={() => {}}
        onCreateOrJoin={noop}
        onOpenMyGames={() => {}}
        onPost={onPost}
      />
    </StoreProvider>,
  );
}

/** The names of the members whose cell in a game's row carries the win mark. */
function winnersIn(container: HTMLElement, gameName: string): string[] {
  const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent ?? '');
  const row = [...container.querySelectorAll('tbody tr')].find((tr) =>
    (tr.querySelector('th')?.textContent ?? '').startsWith(gameName),
  );
  if (!row) throw new Error(`no row for ${gameName}`);
  return [...row.querySelectorAll('td')]
    .map((td, i) => (td.querySelector('.cell.win') ? headers[i + 1] : null))
    .filter((n): n is string => n !== null);
}

describe('grid winner mark', () => {
  it('marks only the single winner', () => {
    const { container } = renderGrid(
      stateWith([post('jonas', wordle(3)), post('priya', wordle(4)), post('ana', wordle('X'))]),
    );
    expect(winnersIn(container, 'Wordle')).toEqual(['Jonas']);
    expect(container.querySelectorAll('.cell.win')).toHaveLength(1);
  });

  it('marks every member tied for 1st', () => {
    const { container } = renderGrid(
      stateWith([post('jonas', wordle(3)), post('priya', wordle(3)), post('leo', wordle(5))]),
    );
    expect(winnersIn(container, 'Wordle')).toEqual(['Jonas', 'Priya']);
  });

  it('marks no one when everyone failed', () => {
    const { container } = renderGrid(stateWith([post('jonas', wordle('X')), post('priya', wordle('X'))]));
    expect(container.querySelectorAll('.cell.win')).toHaveLength(0);
    expect(screen.getAllByText('fail')).toHaveLength(2);
  });

  it('marks my own winning cell, under my "(you)" header', () => {
    const { container } = renderGrid(stateWith([post('maya', wordle(2)), post('jonas', wordle(3))]));
    expect(winnersIn(container, 'Wordle')).toEqual(['Maya (you)']);
    const you = container.querySelectorAll('thead th.you');
    expect(you).toHaveLength(1);
    expect(you[0]?.textContent).toBe('Maya (you)');
  });

  it('shows no letter avatars in the column headers', () => {
    const { container } = renderGrid(stateWith([]));
    expect(container.querySelector('thead .av')).toBeNull();
    const headers = [...container.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(headers).toEqual(['Game', 'Maya (you)', 'Jonas', 'Priya', 'Leo', 'Ana']);
  });
});

const SWIPE_NOTE = 'Swipe sideways for more people. Tap a game for its full board. * = Wordle hard mode.';
const POST_HINT = 'Played? Tap Copy in the game, then + Post.';
const note = (container: HTMLElement) => container.querySelector('p.note');

describe('the note under the grid', () => {
  it('says how to post when I have no posts at all', () => {
    const { container } = renderGrid(stateWith([]));
    expect(note(container)).toHaveTextContent(POST_HINT, { normalizeWhitespace: true });
    expect(note(container)?.querySelector('b')?.textContent).toBe('+ Post');
    expect(screen.queryByText(/Swipe sideways/)).toBeNull();
  });

  it('still says how to post when only other members have posted', () => {
    const { container } = renderGrid(stateWith([post('jonas', wordle(3)), post('priya', wordle(4))]));
    expect(note(container)?.textContent).toBe(POST_HINT);
  });

  it('switches to the swipe note once I have posted', () => {
    const { container } = renderGrid(stateWith([post('maya', wordle(3))]));
    expect(note(container)?.textContent).toBe(SWIPE_NOTE);
    expect(screen.queryByText(/Played\?/)).toBeNull();
  });

  it('counts a post of mine from an earlier loaded day', () => {
    const old = { ...post('maya', wordle(3)), day: addDays(TODAY, -3) };
    const { container } = renderGrid(stateWith([old]));
    expect(note(container)?.textContent).toBe(SWIPE_NOTE);
  });
});

describe('the top "+ Post" button', () => {
  it('sits on the top line between the brand and my profile tile', () => {
    const { container } = renderGrid(stateWith([]));
    const button = screen.getByRole('button', { name: 'Post a score' });
    expect(button).toHaveTextContent(/^\+ Post$/);
    expect(button).toHaveClass('post-top');
    expect(button).toHaveAttribute('type', 'button');
    const top = container.querySelector('.app-header .top');
    expect(top).not.toBeNull();
    const kids = [...(top as HTMLElement).children];
    expect(kids.map((el) => el.className)).toEqual(['brand', 'post-top', 'me']);
  });

  it('calls onPost once per tap', () => {
    const onPost = vi.fn();
    renderGrid(stateWith([]), onPost);
    fireEvent.click(screen.getByRole('button', { name: 'Post a score' }));
    expect(onPost).toHaveBeenCalledTimes(1);
  });

  it('is the only post button: no .postbar and no "+ Post a score" left', () => {
    for (const s of [stateWith([]), stateWith([post('maya', wordle(3))])]) {
      const { container, unmount } = renderGrid(s);
      expect(container.querySelector('.postbar')).toBeNull();
      expect(container.querySelector('.post-hint')).toBeNull();
      expect(screen.queryByRole('button', { name: '+ Post a score' })).toBeNull();
      expect(screen.queryByText('+ Post a score')).toBeNull();
      expect(screen.queryByText(/Paste a result or share it/)).toBeNull();
      expect(screen.getAllByRole('button', { name: 'Post a score' })).toHaveLength(1);
      expect(container.querySelectorAll('.post-top')).toHaveLength(1);
      unmount();
    }
  });
});

describe('a hostile custom game name in my "Post" cell', () => {
  const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>"\' onmouseover=alert(1)';

  function hostileState(): AppState {
    const evil: CustomGameRule = {
      id: 'evil',
      name: EVIL,
      direction: 'higher',
      matchText: 'Evil #',
      scoreIndex: 1,
      puzzleIndex: 0,
    };
    const base = stateWith([]);
    return {
      ...base,
      customGames: [evil],
      groups: base.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, gameIds: [...g.gameIds, evil.id] } : g)),
    };
  }

  function expectNoInjectedElements(container: HTMLElement) {
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('[onerror], [onmouseover]')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  }

  it('renders the name as text in the label, and the button still posts', () => {
    const onPost = vi.fn();
    const { container } = renderGrid(hostileState(), onPost);
    const button = screen.getByRole('button', { name: `Post your ${EVIL} score` });
    expect(button.getAttribute('aria-label')).toBe(`Post your ${EVIL} score`);
    expect(button.textContent).toBe('Post');
    expect(button.children).toHaveLength(0);
    const row = button.closest('tr') as HTMLElement;
    expect(within(row).getByRole('rowheader').textContent).toContain(EVIL);
    expectNoInjectedElements(container);
    fireEvent.click(button);
    expect(onPost).toHaveBeenCalledTimes(1);
    expectNoInjectedElements(container);
  });
});
