// "Post from the Share menu": the profile row, the post-sheet hint, and the
// setup page that makes and copies the posting key. Sample mode, as an iPhone.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState, SAMPLE_MEMBER_ID, wordleNumber } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import { localDay } from '../lib/dates';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));
const device = vi.hoisted(() => ({ ios: true }));
vi.mock('../lib/installContext', async (importActual) => ({
  ...(await importActual<typeof import('../lib/installContext')>()),
  isIos: () => device.ios,
}));
vi.mock('../lib/postingKey', async (importActual) => ({
  ...(await importActual<typeof import('../lib/postingKey')>()),
  SHORTCUT_URL: 'https://www.icloud.com/shortcuts/abc123',
}));

const KEY_FORMAT = /^bb_[0-9A-HJKMNP-TV-Z]{32}$/;
const WORDLE = `Wordle ${wordleNumber(localDay()).toLocaleString('en-US')} 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟨⬛\n🟩🟩🟩🟩🟩`;

function renderApp() {
  return render(
    <AuthProvider>
      <StoreProvider initialState={sampleState(localDay())}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
}

const click = async (name: string | RegExp, within_: HTMLElement = document.body) => {
  await act(async () => {
    fireEvent.click(within(within_).getByRole('button', { name }));
  });
};

let clipboard: string;
beforeEach(() => {
  device.ios = true;
  localStorage.clear();
  clipboard = '';
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: vi.fn(async (text: string) => void (clipboard = text)),
      readText: vi.fn(async () => clipboard),
    },
  });
});
afterEach(() => Reflect.deleteProperty(navigator, 'clipboard'));

async function openSetup() {
  renderApp();
  await click(/Profile|Maya/);
  await click(/Post from the Share menu/);
}

describe('finding it', () => {
  it('is a row in the profile on iPhone', async () => {
    renderApp();
    await click(/Profile|Maya/);
    expect(screen.getByRole('button', { name: /Post from the Share menu/ })).toHaveTextContent('Not set up');
  });

  it('isn’t offered on other phones or computers', async () => {
    device.ios = false;
    renderApp();
    await click(/Profile|Maya/);
    expect(screen.queryByRole('button', { name: /Post from the Share menu/ })).toBeNull();
  });

  it('is suggested in the post sheet once a score is in, until “Not now”', async () => {
    renderApp();
    await click('+ Post a score');
    const sheet = screen.getByRole('dialog', { name: 'Post a score' });
    expect(within(sheet).queryByText(/Faster next time/)).toBeNull();
    fireEvent.change(within(sheet).getByRole('textbox'), { target: { value: WORDLE } });
    expect(within(sheet).getByText(/Faster next time/)).toBeInTheDocument();
    await click('Not now', sheet);
    expect(within(sheet).queryByText(/Faster next time/)).toBeNull();
  });

  it('“Set it up” in the post sheet opens the setup page', async () => {
    renderApp();
    await click('+ Post a score');
    const sheet = screen.getByRole('dialog', { name: 'Post a score' });
    fireEvent.change(within(sheet).getByRole('textbox'), { target: { value: WORDLE } });
    await click('Set it up', sheet);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Post from the Share menu');
  });
});

describe('the setup page', () => {
  it('starts not connected, with the steps', async () => {
    await openSetup();
    expect(screen.getByText('Not connected yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add the Shortcut' })).toHaveAttribute(
      'href',
      'https://www.icloud.com/shortcuts/abc123',
    );
  });

  it('makes a key, copies it, and never shows it', async () => {
    await openSetup();
    await click('Copy my key');
    expect(clipboard).toMatch(KEY_FORMAT);
    expect(screen.getByText('✓ Copied')).toBeInTheDocument();
    expect(screen.queryByText(clipboard)).toBeNull();
    expect(document.body.textContent).not.toContain(clipboard);
    expect(screen.getByText(clipboard.slice(-4))).toBeInTheDocument(); // "ends in …"
    expect(localStorage.getItem(`brag-board.posting-key.${SAMPLE_MEMBER_ID}`)).toBe(clipboard);
  });

  it('copies the same key again later', async () => {
    await openSetup();
    await click('Copy my key');
    const first = clipboard;
    clipboard = '';
    await click('Copy my key');
    expect(clipboard).toBe(first);
  });

  it('copies the test message for the Shortcut', async () => {
    await openSetup();
    await click('Copy a test message');
    expect(clipboard).toBe('Brag Board test');
  });

  it('resets the key after asking, and the new key replaces the old one', async () => {
    await openSetup();
    await click('Copy my key');
    const old = clipboard;
    await click('Reset key');
    expect(screen.getByRole('dialog', { name: 'Reset your posting key?' })).toHaveTextContent(
      'Your Shortcut stops working right away',
    );
    await click('Keep my key');
    expect(screen.queryByRole('dialog')).toBeNull();

    await click('Reset key');
    await click('Reset key', screen.getByRole('dialog'));
    expect(screen.getByText(/New key made/)).toBeInTheDocument();
    await click('Copy new key');
    expect(clipboard).toMatch(KEY_FORMAT);
    expect(clipboard).not.toBe(old);
  });

  it('says so when copying fails', async () => {
    await openSetup();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) },
    });
    await click('Copy my key');
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t copy');
  });

  it('goes back to the profile', async () => {
    await openSetup();
    await click('‹ Profile');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Profile');
  });
});
