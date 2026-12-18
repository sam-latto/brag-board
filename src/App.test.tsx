import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { parseShare } from './games/parseShare';
import { sampleState, wordleNumber } from './data/sampleData';
import { AuthProvider } from './data/auth';
import { StoreProvider } from './data/store';
import type { AppState } from './data/types';
import { addDays, localDay } from './lib/dates';

const TODAY = localDay();
const YESTERDAY = addDays(TODAY, -1);
const wordleToday = `Wordle ${wordleNumber(TODAY).toLocaleString('en-US')}`;
const wordleYesterday = `Wordle ${wordleNumber(YESTERDAY).toLocaleString('en-US')}`;
const miniFor = (day: string, time: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return `I solved the ${m}/${d}/${y} New York Times Mini Crossword in ${time}!`;
};

/** Sample data without one of Maya's posts, so that game and day are free to post. */
function sampleWithout(gameId: string, day: string): AppState {
  const s = sampleState(TODAY);
  return {
    ...s,
    posts: s.posts.filter((p) => !(p.memberId === 'maya' && p.result.gameId === gameId && p.day === day)),
  };
}

function renderApp(
  state: AppState = sampleState(TODAY),
  initialShare: string | null = null,
  initialJoin: string | null = null,
) {
  return render(
    <AuthProvider>
      <StoreProvider initialState={state}>
        <App initialShare={initialShare} initialJoin={initialJoin} />
      </StoreProvider>
    </AuthProvider>,
  );
}

async function openPostSheet() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '+ Post a score' }));
  });
  return screen.getByRole('dialog', { name: 'Post a score' });
}

function typeShare(dialog: HTMLElement, text: string) {
  fireEvent.change(within(dialog).getByLabelText('Your shared result'), { target: { value: text } });
}

function rowFor(gameName: string): HTMLElement {
  const button = screen.getByRole('button', { name: new RegExp(`^${gameName}`) });
  return button.closest('tr') as HTMLElement;
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('group grid', () => {
  it('shows members as columns with me first, and games as rows', () => {
    renderApp();
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(headers[0]).toBe('Game');
    expect(headers[1]).toContain('Maya (you)');
    expect(screen.getAllByRole('row')).toHaveLength(1 + 7);
  });

  it('tapping a game opens its detail view with everyone’s full result', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /^Wordle/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Wordle' })).toBeInTheDocument();
    const board = screen.getByRole('list', { name: 'Wordle results, best first' });
    const cards = within(board).getAllByRole('listitem');
    expect(cards[0]).toHaveTextContent('Jonas');
    expect(cards[0]?.querySelector('pre.share')?.textContent).toMatch(new RegExp(`^${wordleToday} 3/6`));
    fireEvent.click(screen.getByRole('button', { name: 'Lunch Crew' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('opens a screenshot full screen from the detail view', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: /^Wordle/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Jonas’s screenshot' }));
    expect(screen.getByRole('dialog', { name: 'Jonas’s screenshot' })).toBeInTheDocument();
  });

  it('switches between my two groups, showing only that group’s members', () => {
    renderApp();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toContainEqual(
      expect.stringContaining('Jonas'),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Family/ }));
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');
    expect(headers.some((h) => h.includes('Rosa'))).toBe(true);
    expect(headers.some((h) => h.includes('Jonas'))).toBe(false);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3);
  });
});

describe('posting a copied result (iPhone has no share into the app)', () => {
  function copied(text: string | Error) {
    const readText = vi.fn();
    if (text instanceof Error) readText.mockRejectedValue(text);
    else readText.mockResolvedValue(text);
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    return readText;
  }
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('fills the sheet with a copied game result when + Post a score is tapped', async () => {
    const readText = copied('PaintSwirl #21 — 250/300\n🟩 90   🟥 80   🟨 80');
    renderApp();
    const dialog = await openPostSheet();
    expect(readText).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByRole('textbox')).toHaveValue('PaintSwirl #21 — 250/300\n🟩 90   🟥 80   🟨 80');
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeEnabled();
  });

  it('never shows other copied text, like a password or a message', async () => {
    copied('my secret password 123');
    renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
    expect(screen.queryByText(/secret password/)).not.toBeInTheDocument();
  });

  it('a second tap while iPhone waits for Paste doesn’t ask again', async () => {
    let answer: (text: string) => void = () => undefined;
    const readText = vi.fn(() => new Promise<string>((resolve) => (answer = resolve)));
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    renderApp();
    const post = screen.getByRole('button', { name: '+ Post a score' });
    fireEvent.click(post);
    fireEvent.click(post);
    expect(readText).toHaveBeenCalledTimes(1);
    await act(async () => answer(''));
    expect(screen.getByRole('dialog', { name: 'Post a score' })).toBeInTheDocument();
  });

  it('opens an empty sheet when the person says no to pasting', async () => {
    copied(new Error('NotAllowedError'));
    renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
  });

  it('ignores copied text that is too long to be a result', async () => {
    copied(`${wordleToday} 3/6\n${'x'.repeat(3000)}`);
    renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByRole('textbox')).toHaveValue('');
  });
});

describe('post score sheet', () => {
  it('reads the pasted text and shows what it found', async () => {
    renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeDisabled();
    typeShare(dialog, 'PaintSwirl #21 — 250/300\n🟩 90   🟥 80   🟨 80');
    expect(within(dialog).getByText('PaintSwirl')).toBeInTheDocument();
    expect(within(dialog).getByText(/Puzzle 21/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeEnabled();
  });

  it('says when it does not recognize the game', async () => {
    renderApp();
    const dialog = await openPostSheet();
    typeShare(dialog, 'hello there');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('doesn’t recognize that game');
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeDisabled();
  });

  it('blocks posting the same puzzle twice', async () => {
    renderApp();
    const dialog = await openPostSheet();
    typeShare(dialog, `${wordleToday} 2/6`); // Maya already posted today's Wordle
    expect(within(dialog).getByRole('alert')).toHaveTextContent('You already posted Wordle for today.');
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeDisabled();
  });

  it('posts and the score shows in the grid with its place', async () => {
    renderApp();
    const before = within(rowFor('PaintSwirl')).getAllByRole('cell')[0]!;
    expect(within(before).getByRole('link', { name: 'Play PaintSwirl, opens outside Brag Board' })).toBeInTheDocument();

    const dialog = await openPostSheet();
    typeShare(dialog, 'PaintSwirl #21 — 250/300');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Post' }));
    });
    expect(screen.queryByRole('dialog', { name: 'Post a score' })).not.toBeInTheDocument();

    const mine = within(rowFor('PaintSwirl')).getAllByRole('cell')[0]!;
    expect(mine).toHaveTextContent('250');
    expect(mine).toHaveTextContent('1st');
  });

  it('a post shows in both of my groups', async () => {
    renderApp(sampleWithout('nyt-mini', TODAY));
    const dialog = await openPostSheet();
    typeShare(dialog, miniFor(TODAY, '0:10'));
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Post' }));
    });
    expect(within(rowFor('NYT Mini')).getAllByRole('cell')[0]).toHaveTextContent('0:10');
    fireEvent.click(screen.getByRole('button', { name: /^Family/ }));
    expect(within(rowFor('NYT Mini')).getAllByRole('cell')[0]).toHaveTextContent('0:10');
  });

  it('refuses an old puzzle instead of counting it as today’s', async () => {
    renderApp(sampleWithout('nyt-mini', TODAY));
    const dialog = await openPostSheet();
    typeShare(dialog, miniFor('2020-01-01', '0:10'));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Only today’s and yesterday’s puzzles can be posted.');
    expect(within(dialog).getByRole('button', { name: 'Post' })).toBeDisabled();
  });

  it('files yesterday’s puzzle under yesterday, not today', async () => {
    renderApp(sampleWithout('wordle', YESTERDAY));
    const dialog = await openPostSheet();
    typeShare(dialog, `${wordleYesterday} 1/6`);
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Post' }));
    });
    expect(within(rowFor('Wordle')).getAllByRole('cell')[0]).not.toHaveTextContent(/^1\//);
    fireEvent.click(screen.getByRole('button', { name: /^Previous day/ }));
    const mine = within(rowFor('Wordle')).getAllByRole('cell')[0]!;
    expect(mine).toHaveTextContent('1/6');
    expect(mine).toHaveTextContent('1st');
  });

  it('opens pre-filled with a shared result', () => {
    renderApp(undefined, 'Farflung #74 · 480/500 km');
    const dialog = screen.getByRole('dialog', { name: 'Post a score' });
    expect(within(dialog).getByLabelText('Your shared result')).toHaveValue('Farflung #74 · 480/500 km');
    // Nothing is posted until the person taps Post.
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    });
    const mine = within(rowFor('Farflung')).getAllByRole('cell')[0]!;
    expect(mine).not.toHaveTextContent('480');
  });

  it('limits the length of the text box', async () => {
    renderApp();
    const dialog = await openPostSheet();
    expect(within(dialog).getByLabelText('Your shared result')).toHaveAttribute('maxLength', '2000');
  });
});

describe('untrusted text renders as plain text', () => {
  const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:alert(1)">x</a>';

  function stateWithEvil(): AppState {
    const s = sampleState(TODAY);
    const text = `Wordle 2,007 2/6\n${EVIL}`;
    const outcome = parseShare(text);
    if (!outcome.ok) throw new Error('did not parse');
    return {
      ...s,
      members: s.members.map((m) => (m.id === 'ana' ? { ...m, name: `<b>Ana</b>${EVIL}` } : m)),
      groups: s.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, name: `<i>Lunch</i>${EVIL}` } : g)),
      posts: [
        ...s.posts,
        {
          id: 'evil',
          memberId: 'ana',
          day: TODAY,
          postedAt: new Date().toISOString(),
          text: outcome.text,
          result: outcome.result,
        },
      ],
    };
  }

  function expectNoInjectedElements(container: HTMLElement) {
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    const injected = [...container.querySelectorAll('b, i')].filter((el) => /^(Ana|Lunch)$/.test(el.textContent ?? ''));
    expect(injected).toEqual([]);
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  }

  it('in the grid (names, group name)', () => {
    const { container } = renderApp(stateWithEvil());
    expect(container.textContent).toContain('<b>Ana</b>');
    expect(container.textContent).toContain('<i>Lunch</i>');
    expectNoInjectedElements(container);
  });

  it('in the game detail view (shared text)', () => {
    const { container } = renderApp(stateWithEvil());
    fireEvent.click(screen.getByRole('button', { name: /^Wordle/ }));
    const pres = [...container.querySelectorAll('pre.share')].map((p) => p.textContent);
    expect(pres.some((t) => t?.includes(EVIL))).toBe(true);
    expectNoInjectedElements(container);
  });

  it('in the post sheet preview, from a shared result', () => {
    const { baseElement } = renderApp(undefined, `Krillion #155 🦐\n300\n${EVIL}`);
    const dialog = screen.getByRole('dialog', { name: 'Post a score' });
    expect(within(dialog).getByText('Krillion')).toBeInTheDocument();
    expectNoInjectedElements(baseElement as HTMLElement);
  });
});
