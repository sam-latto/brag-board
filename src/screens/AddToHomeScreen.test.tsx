// The "add to home screen" step before sign-up, and "Paste invite" in the
// home-screen app. The phone is chosen per test.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../data/auth';
import type { InstallContext } from '../lib/installContext';
import { Root } from '../Root';

// Signed out, as for someone new. Nothing here signs up.
const fakeClient = vi.hoisted(() => ({
  auth: {
    onAuthStateChange(listener: (event: string, session: null) => void) {
      listener('INITIAL_SESSION', null);
      return { data: { subscription: { unsubscribe: () => undefined } } };
    },
  },
}));
vi.mock('../data/supabaseClient', () => ({ supabase: fakeClient }));

const phone = vi.hoisted(() => ({ context: 'desktop' as InstallContext, isIpad: false }));
vi.mock('../lib/installContext', async (importActual) => ({
  ...(await importActual<typeof import('../lib/installContext')>()),
  detectInstallContext: () => phone.context,
  isIpad: () => phone.isIpad,
}));

const CODE = '7KQ2-M9XD-4HPT';

function renderRoot(initialJoin: string | null = null) {
  return render(
    <AuthProvider>
      <Root initialShare={null} initialJoin={initialJoin} />
    </AuthProvider>,
  );
}

const heading = () => screen.getByRole('heading', { level: 1 });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

function stubClipboard(read: () => Promise<string>) {
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: vi.fn(read), writeText } });
  return writeText;
}

beforeEach(() => {
  localStorage.clear();
  phone.isIpad = false;
});
afterEach(() => Reflect.deleteProperty(navigator, 'clipboard'));

describe('the add-to-home-screen step', () => {
  it('is skipped on a computer and in the home-screen app', () => {
    for (const context of ['desktop', 'standalone'] as const) {
      phone.context = context;
      const { unmount } = renderRoot();
      expect(heading()).toHaveTextContent('Welcome to Brag Board');
      unmount();
    }
  });

  it('comes first in iPhone Safari, with the steps written out', () => {
    phone.context = 'ios-safari';
    renderRoot();
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(heading()).toHaveTextContent('Put Brag Board on your Home Screen');
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps).toEqual([
      expect.stringContaining('Tap Share'),
      expect.stringContaining('Tap Add to Home Screen, then Add'),
      expect.stringContaining('Open Brag Board from your Home Screen'),
    ]);
    expect(steps[0]).toContain('At the bottom of Safari');
    expect(steps[1]).toContain('Tap View More');
    expect(screen.getByText(/on iPhone, an account/)).toBeInTheDocument();
  });

  it('says where Share is on an iPad', () => {
    phone.context = 'ios-safari';
    phone.isIpad = true;
    renderRoot();
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps[0]).toContain('At the top right of Safari');
    expect(steps[1]).toContain('Tap View More');
    expect(screen.getByText(/on iPad, an account/)).toBeInTheDocument();
  });

  it('warns before continuing in Safari, then remembers the choice', () => {
    phone.context = 'ios-safari';
    const { unmount } = renderRoot();
    click('Continue in Safari instead');
    expect(screen.getByRole('dialog')).toHaveTextContent('your account will only be in Safari');
    click('Add to Home Screen first');
    expect(heading()).toHaveTextContent('Put Brag Board on your Home Screen');

    click('Continue in Safari instead');
    click('Continue in Safari');
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
    unmount();

    renderRoot();
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
  });

  it('sends other iPhone browsers to Safari first', () => {
    phone.context = 'ios-other';
    renderRoot();
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Open this page in Safari');
    expect(screen.getByRole('button', { name: 'Continue in this browser instead' })).toBeInTheDocument();
  });

  it('lets an invite be copied, to paste in the app', async () => {
    phone.context = 'ios-safari';
    const writeText = stubClipboard(() => Promise.resolve(''));
    renderRoot(CODE);
    expect(heading()).toHaveTextContent('You’re invited!');
    expect(screen.getByText(CODE)).toBeInTheDocument();
    await act(async () => click('Copy invite'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?join=${encodeURIComponent(CODE)}`);
    expect(screen.getByText(/Invite copied/)).toBeInTheDocument();
  });

  it('on Android, shows the menu steps and continues without a warning', () => {
    phone.context = 'android';
    renderRoot();
    expect(heading()).toHaveTextContent('Install Brag Board');
    expect(screen.queryByRole('button', { name: 'Install Brag Board' })).toBeNull();
    click('Not now, continue in the browser');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
  });

  it('on Android, offers Chrome’s own install box once Chrome allows it', async () => {
    phone.context = 'android';
    const { listenForInstallPrompt } = await import('../lib/installPrompt');
    listenForInstallPrompt();
    renderRoot();
    const prompt = vi.fn(() => Promise.resolve());
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    await act(async () => click('Install Brag Board'));
    expect(prompt).toHaveBeenCalledOnce();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(heading()).toHaveTextContent('Brag Board is installed');
  });
});

describe('Paste invite in the home-screen app', () => {
  beforeEach(() => (phone.context = 'standalone'));

  it('reads an invite link from the clipboard, only when tapped', async () => {
    const clipboard = stubClipboard(() => Promise.resolve(`Join Lunch Crew https://x.app/?join=${CODE}`));
    renderRoot();
    expect(navigator.clipboard.readText).not.toHaveBeenCalled();
    await act(async () => click('Paste invite'));
    expect(clipboard).not.toHaveBeenCalled();
    expect(heading()).toHaveTextContent('You’re invited!');
    expect(screen.getByRole('status')).toHaveTextContent(CODE);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('lets a pasted invite be changed', async () => {
    stubClipboard(() => Promise.resolve(CODE));
    renderRoot();
    await act(async () => click('Paste invite'));
    click('Change');
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeInTheDocument();
  });

  it('shows only a real invite code, never other text from the link', () => {
    phone.context = 'ios-safari';
    renderRoot('CALL 555-0100 TO VERIFY');
    expect(screen.queryByText(/555-0100/)).toBeNull();
    expect(heading()).toHaveTextContent('Put Brag Board on your Home Screen');
  });

  it('says so when what was copied isn’t an invite', async () => {
    stubClipboard(() => Promise.resolve('Wordle 1,642 3/6'));
    renderRoot();
    await act(async () => click('Paste invite'));
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t find an invite');
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
  });

  it('isn’t offered in a phone browser that already has the invite link', () => {
    phone.context = 'desktop';
    renderRoot();
    expect(screen.queryByRole('button', { name: 'Paste invite' })).toBeNull();
  });
});

describe('Paste invite when the clipboard misbehaves', () => {
  beforeEach(() => (phone.context = 'standalone'));
  afterEach(() => vi.useRealTimers());

  it('says nothing was found if reading is refused, and lets the person try again', async () => {
    stubClipboard(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    renderRoot();
    await act(async () => click('Paste invite'));
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t find an invite');
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeEnabled();

    stubClipboard(() => Promise.resolve(CODE));
    await act(async () => click('Paste invite'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(CODE);
  });

  it('gives up if the paste prompt never answers', async () => {
    vi.useFakeTimers();
    stubClipboard(() => new Promise<string>(() => undefined));
    renderRoot();
    await act(async () => click('Paste invite'));
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t find an invite');
  });

  it('says nothing was found when the browser has no clipboard reading', async () => {
    renderRoot();
    await act(async () => click('Paste invite'));
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t find an invite');
  });

  it('never shows or keeps other copied text', async () => {
    const secret = 'hunter2-my-bank-password';
    stubClipboard(() => Promise.resolve(secret));
    const { container } = renderRoot();
    await act(async () => click('Paste invite'));
    expect(container.textContent).not.toContain(secret);
    expect(JSON.stringify({ ...localStorage })).not.toContain(secret);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(secret);
  });

  it('keeps only the code from a pasted link on another site', async () => {
    stubClipboard(() => Promise.resolve(`https://evil.example/phish?join=${CODE}`));
    const { container } = renderRoot();
    await act(async () => click('Paste invite'));
    expect(screen.getByRole('status')).toHaveTextContent(CODE);
    expect(container.textContent).not.toContain('evil.example');
    expect(container.querySelector('a[href*="evil"]')).toBeNull();
  });

  it('is offered on Android too, but not in iPhone Safari after skipping the step', () => {
    phone.context = 'android';
    localStorage.setItem('brag-board.install-step-skipped', '1');
    const { unmount } = renderRoot();
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeInTheDocument();
    unmount();
    phone.context = 'ios-safari';
    renderRoot();
    expect(screen.queryByRole('button', { name: 'Paste invite' })).toBeNull();
  });
});

describe('untrusted text from ?join=', () => {
  const HOSTILE = '<img src=x onerror="alert(1)">';

  it('is never shown or run on the iPhone step', () => {
    phone.context = 'ios-safari';
    const { container } = renderRoot(HOSTILE);
    expect(screen.queryByText(HOSTILE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy invite' })).toBeNull();
    expect(container.querySelector('img[src="x"], [onerror]')).toBeNull();
  });

  it('is never shown or run on the Android sign-up row', () => {
    phone.context = 'android';
    localStorage.setItem('brag-board.install-step-skipped', '1');
    const { container } = renderRoot(HOSTILE);
    expect(screen.queryByText(HOSTILE)).toBeNull();
    expect(screen.getByRole('button', { name: 'Paste invite' })).toBeInTheDocument();
    expect(container.querySelector('img[src="x"], [onerror]')).toBeNull();
  });

  it('copies a real code only as a link to this site', async () => {
    phone.context = 'ios-safari';
    const writeText = stubClipboard(() => Promise.resolve(''));
    renderRoot(CODE);
    await act(async () => click('Copy invite'));
    const copied = new URL(String(writeText.mock.calls[0]?.[0 as never]));
    expect(copied.origin).toBe(window.location.origin);
    expect(copied.searchParams.get('join')).toBe(CODE);
  });

  it('writes nothing to storage but the "continue in the browser" choice', async () => {
    phone.context = 'ios-safari';
    stubClipboard(() => Promise.resolve(''));
    renderRoot(CODE);
    await act(async () => click('Copy invite'));
    click('Join in Safari instead');
    click('Continue in Safari');
    expect(Object.keys(localStorage)).toEqual(['brag-board.install-step-skipped']);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('copying on the iPhone step when the clipboard refuses', () => {
  it('keeps the "copy it now" hint instead of claiming it was copied', async () => {
    phone.context = 'ios-safari';
    const writeText = vi.fn(() => Promise.reject(new DOMException('denied', 'NotAllowedError')));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderRoot(CODE);
    await act(async () => click('Copy invite'));
    expect(screen.getByText(/Copy it now/)).toBeInTheDocument();
    expect(screen.queryByText(/Invite copied/)).toBeNull();
  });

  it('copies only this site’s address from another iPhone browser', async () => {
    phone.context = 'ios-other';
    const writeText = stubClipboard(() => Promise.resolve(''));
    renderRoot();
    await act(async () => click('Copy the link,'));
    expect(writeText).toHaveBeenCalledWith(window.location.origin);
    expect(screen.getByRole('button', { name: 'Link copied,' })).toBeInTheDocument();
  });
});

describe('another iPhone browser with an invite', () => {
  it('copies a link to this site that keeps the invite', async () => {
    phone.context = 'ios-other';
    const writeText = stubClipboard(() => Promise.resolve(''));
    renderRoot(CODE);
    await act(async () => click('Copy the link,'));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?join=${encodeURIComponent(CODE)}`);
  });
});
