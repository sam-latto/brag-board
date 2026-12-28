// The board's card for the "Add to Brag Board" Shortcut, its "Not now", and the
// profile and post sheet that follow the same status. Sample mode, as an iPhone.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { SAMPLE_MEMBER_ID, sampleState, wordleNumber } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { PostingKeyInfo } from '../data/types';
import { localDay } from '../lib/dates';

const SHORTCUT = 'https://www.icloud.com/shortcuts/abc123';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));
const device = vi.hoisted(() => ({ ios: true, link: null as string | null }));
vi.mock('../lib/installContext', async (importActual) => ({
  ...(await importActual<typeof import('../lib/installContext')>()),
  isIos: () => device.ios,
}));
vi.mock('../lib/postingKey', async (importActual) => {
  const actual = await importActual<typeof import('../lib/postingKey')>();
  return {
    makePostingKey: actual.makePostingKey,
    savedPostingKey: actual.savedPostingKey,
    savePostingKey: actual.savePostingKey,
    get SHORTCUT_URL() {
      return device.link;
    },
  };
});
vi.mock('../lib/images', async (importActual) => ({
  ...(await importActual<typeof import('../lib/images')>()),
  prepareScreenshot: async (blob: Blob) => ({ ok: true, blob }),
}));

const NOW = new Date().toISOString();
const UNFINISHED: PostingKeyInfo = { last4: '7QXM', createdAt: NOW, lastUsedAt: null };
const CONNECTED: PostingKeyInfo = { ...UNFINISHED, lastUsedAt: NOW };
const WORDLE = `Wordle ${wordleNumber(localDay()).toLocaleString('en-US')} 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟨⬛\n🟩🟩🟩🟩🟩`;

function renderApp(postingKey: PostingKeyInfo | null | undefined, more: object = {}) {
  const sample = sampleState(localDay());
  // Maya hasn't posted today, so Wordle can be.
  const posts = sample.posts.filter((p) => p.memberId !== SAMPLE_MEMBER_ID || p.day !== localDay());
  return render(
    <AuthProvider>
      <StoreProvider initialState={{ ...sample, posts, postingKey, ...more }}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
}

const click = async (name: string | RegExp, inside: HTMLElement = document.body) => {
  await act(async () => {
    fireEvent.click(within(inside).getByRole('button', { name }));
  });
};
const card = () => screen.queryByRole('complementary', { name: 'Post from the Share menu' });
const sheet = () => screen.getByRole('dialog', { name: 'Post a score' });
async function openSheet() {
  await click('Post a score');
  fireEvent.change(within(sheet()).getByRole('textbox'), { target: { value: WORDLE } });
}
async function declineCard() {
  await click('Not now', card()!);
  await click('Got it');
}

beforeEach(() => {
  device.ios = true;
  device.link = SHORTCUT;
  localStorage.clear();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async () => {}), readText: vi.fn(async () => '') },
  });
});
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
  vi.restoreAllMocks();
});

describe('the card', () => {
  it('offers setup on a board, and Back returns there', async () => {
    renderApp(null);
    expect(card()).toHaveTextContent('Post from a game’s Share menu');
    await click('Set it up', card()!);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Post from the Share menu');
    await click('Lunch Crew');
    expect(card()).toBeInTheDocument();
  });

  it('says to finish once a key is made but not used', async () => {
    renderApp(null);
    await click('Set it up', card()!);
    await click('Copy my key');
    await click('Lunch Crew');
    expect(card()).toHaveTextContent('Finish setting up the Share menu');
    expect(within(card()!).getByRole('button', { name: 'Finish' })).toBeInTheDocument();
  });

  it('isn’t shown once connected, even with no key saved on this phone', () => {
    renderApp(CONNECTED);
    expect(card()).toBeNull();
  });

  it('isn’t shown when the status isn’t known', () => {
    renderApp(undefined);
    expect(card()).toBeNull();
  });

  it('is only for iPhone and iPad', () => {
    device.ios = false;
    renderApp(null);
    expect(card()).toBeNull();
  });

  it('needs the Shortcut’s link', () => {
    device.link = null;
    renderApp(null);
    expect(card()).toBeNull();
  });

  it('shows on My games too, for someone with no group', async () => {
    renderApp(null, { groups: [] });
    expect(card()).toBeNull(); // Welcome
    await click('Play on my own for now');
    expect(card()).toBeInTheDocument();
  });
});

describe('“Not now”', () => {
  it('says where to find it, until closed, then moves focus to the board’s name', async () => {
    renderApp(null);
    await click('Not now', card()!);
    expect(card()).toBeNull();
    const popup = screen.getByRole('dialog', { name: 'Set it up any time' });
    expect(popup).toHaveTextContent('Tap M at the top right to open your profile, then Post from the Share menu.');
    await click('Got it', popup);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.switcher > summary'));
  });

  it('popup closes with Escape', async () => {
    renderApp(null);
    await click('Not now', card()!);
    const popup = screen.getByRole<HTMLDialogElement>('dialog', { name: 'Set it up any time' });
    // jsdom has no Escape for dialogs: a browser sends "cancel", then closes unless that was stopped.
    const cancel = new Event('cancel', { cancelable: true });
    await act(async () => {
      if (popup.dispatchEvent(cancel)) popup.close();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.switcher > summary'));
  });

  it('closes the card for good, and pauses the post sheet’s hint', async () => {
    const first = renderApp(null);
    await declineCard();
    first.unmount();
    renderApp(null);
    expect(card()).toBeNull();
    await openSheet();
    expect(within(sheet()).queryByText(/Faster next time/)).toBeNull();
  });

  it('on the hint closes the card too, with no popup', async () => {
    renderApp(null);
    await openSheet();
    await click('Not now', sheet());
    expect(screen.queryByRole('dialog', { name: 'Set it up any time' })).toBeNull();
    expect(card()).toBeNull();
  });

  it('lets “Finish” show after starting later, and once more after a new key', async () => {
    localStorage.setItem(`brag-board.share-menu-card-closed.${SAMPLE_MEMBER_ID}`, 'start');
    const first = renderApp(UNFINISHED);
    expect(card()).toHaveTextContent('Finish setting up');
    await declineCard();
    first.unmount();

    const sameKey = renderApp(UNFINISHED);
    expect(card()).toBeNull();
    sameKey.unmount();

    renderApp({ ...UNFINISHED, last4: 'NEW4' });
    expect(card()).toBeInTheDocument();
  });

  it('still closes the card when the phone refuses to store it', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    renderApp(null);
    await declineCard();
    expect(card()).toBeNull();
    await openSheet();
    expect(within(sheet()).queryByText(/Faster next time/)).toBeNull();
  });
});

describe('what’s kept on the phone', () => {
  const CARD_CLOSED = `brag-board.share-menu-card-closed.${SAMPLE_MEMBER_ID}`;
  const HINT_PAUSED = `brag-board.share-menu-hint-hidden-until.${SAMPLE_MEMBER_ID}`;

  it('brings the hint back after 14 days, while the card stays closed', async () => {
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    const first = renderApp(null);
    await declineCard();
    first.unmount();

    clock.mockReturnValue(start + 14 * 86_400_000 - 1000);
    const before = renderApp(null);
    await openSheet();
    expect(sheet()).not.toHaveTextContent('Faster next time');
    before.unmount();

    clock.mockReturnValue(start + 14 * 86_400_000 + 1000);
    renderApp(null);
    expect(card()).toBeNull();
    await openSheet();
    expect(sheet()).toHaveTextContent('Faster next time');
  });

  it.each(['', 'NaN', '{"until":1}', '<img src=x onerror=alert(1)>', '-1'])(
    'still opens, with the card and hint, when the saved values are %j',
    async (junk) => {
      localStorage.setItem(CARD_CLOSED, junk);
      localStorage.setItem(HINT_PAUSED, junk);
      renderApp(null);
      expect(card()).toBeInTheDocument();
      await openSheet();
      expect(sheet()).toHaveTextContent('Faster next time');
      expect(document.querySelector('img[src="x"]')).toBeNull();
    },
  );

  it('keeps only a new key’s last 4 characters for “Not now”, and never shows or logs the key', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    renderApp(null);
    await click('Set it up', card()!);
    await click('Copy my key');
    const key = vi.mocked(navigator.clipboard.writeText).mock.calls[0]![0];
    expect(key).toMatch(/^bb_/);
    expect(document.documentElement.outerHTML).not.toContain(key);
    await click('Lunch Crew');
    await declineCard();

    expect(localStorage.getItem(CARD_CLOSED)).toBe(key.slice(-4));
    const holders = Object.keys(localStorage).filter((name) => localStorage.getItem(name)!.includes(key));
    expect(holders).toEqual([`brag-board.posting-key.${SAMPLE_MEMBER_ID}`]);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(key);
    expect(document.documentElement.outerHTML).not.toContain(key);
    expect(window.location.href).not.toContain(key);
    for (const log of logs) expect(JSON.stringify(log.mock.calls)).not.toContain(key);
  });
});

describe('with “A game you might like”', () => {
  const idea = () => screen.queryByRole('complementary', { name: 'A game you might like' });
  // The idea only shows once you've posted today.
  const postToday = async () => {
    await openSheet();
    await click('Post', sheet());
  };

  it('shows one card at a time, and doesn’t use up the idea’s turn', async () => {
    const first = renderApp(null);
    await postToday();
    expect(card()).toBeInTheDocument();
    expect(idea()).toBeNull();
    await declineCard();
    expect(idea()).toBeNull();
    first.unmount();

    renderApp(CONNECTED);
    await postToday();
    expect(idea()).toBeInTheDocument();
  });
});

describe('the profile row', () => {
  it.each([
    ['not started', null, 'Not set up. Skip the copy and paste.'],
    ['unfinished', UNFINISHED, 'Not connected yet. Finish setting up.'],
    ['connected', CONNECTED, 'Connected. Last used today.'],
    ['not known', undefined, 'Skip the copy and paste.'],
  ])('when %s', async (_, key, words) => {
    renderApp(key);
    await click(/Your profile/);
    const row = screen.getByRole('button', { name: /Post from the Share menu/ });
    expect(row.querySelector('small')).toHaveTextContent(new RegExp(`^${words}$`));
  });
});

describe('the post sheet', () => {
  it('says to finish, or nothing once connected', async () => {
    const first = renderApp(UNFINISHED);
    await openSheet();
    expect(sheet()).toHaveTextContent('Posting from the Share menu isn’t connected yet.');
    first.unmount();
    renderApp(CONNECTED);
    await openSheet();
    expect(sheet()).not.toHaveTextContent('Share menu');
  });

  it('doesn’t open setup while the score is being posted', async () => {
    renderApp(null);
    await openSheet();
    // Not awaited: the save is still on its way when this checks.
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Post' }));
    expect(within(sheet()).getByRole('button', { name: 'Set it up' })).toBeDisabled();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Post a score' })).toBeNull());
  });

  it('keeps the score and screenshot while setting up', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:shot');
    URL.revokeObjectURL = vi.fn();
    renderApp(null);
    await openSheet();
    const input = sheet().querySelector('input[type=file]')!;
    // Not fireEvent's target: the input clears its value, which jsdom ties to the files.
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'shot.png', { type: 'image/png' })] });
    await act(async () => {
      fireEvent.change(input);
    });
    expect(within(sheet()).getByAltText('Your screenshot')).toBeInTheDocument();

    await click('Set it up', sheet());
    await click('Your score');
    expect(within(sheet()).getByRole('textbox')).toHaveValue(WORDLE);
    expect(within(sheet()).getByAltText('Your screenshot')).toBeInTheDocument();

    await click('Post', sheet());
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Post a score' })).toBeNull());
    // The held score is let go: the next sheet starts empty.
    await click('Post a score');
    expect(within(sheet()).getByRole('textbox')).toHaveValue('');
  });

  it.each([
    ['My games', async () => click(/^My games/), () => screen.getByText(/Swipe sideways for earlier days/)],
    ['the history', async () => click(/^History/), () => screen.getByRole('button', { name: /Scores/ })],
  ])('comes back with the score on %s', async (_, open, landmark) => {
    renderApp(null);
    await open();
    expect(landmark()).toBeInTheDocument();
    await openSheet();
    await click('Set it up', sheet());
    await click('Your score');
    expect(landmark()).toBeInTheDocument();
    expect(within(sheet()).getByRole('textbox')).toHaveValue(WORDLE);
  });

  it('brings hostile text back as plain text', async () => {
    const hostile = `${WORDLE}\n</textarea><img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`;
    renderApp(null);
    await click('Post a score');
    fireEvent.change(within(sheet()).getByRole('textbox'), { target: { value: hostile } });
    await click('Set it up', sheet());
    expect(document.body.textContent).not.toContain('onerror');
    await click('Your score');
    expect(within(sheet()).getByRole('textbox')).toHaveValue(hostile);
    expect(document.querySelector('img[src="x"], script')).toBeNull();
    expect(window).not.toHaveProperty('__xss');
  });
});
