// An invite carried into the home-screen app by its icon, from the page's real start (main.tsx):
// Safari's address and manifest while the icon is added, then what the icon opens each time.
import { readFileSync } from 'node:fs';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InstallContext } from './lib/installContext';

const CODE = '7KQ2-M9XD-4HPT';
const OTHER_CODE = 'F4MV-2RTB-9KXQ';

const phone = vi.hoisted(() => ({ context: 'ios-safari' as InstallContext, ios: true }));
vi.mock('./lib/installContext', async (importActual) => ({
  ...(await importActual<typeof import('./lib/installContext')>()),
  detectInstallContext: () => phone.context,
  isIos: () => phone.ios,
}));

// Signed out, or signed in with a sample account.
const account = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock('./data/auth', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ ready: true, userId: account.userId, signUp: async () => ({ ok: true }) }),
}));
// The sample store always answers, so a failed look-up is made here.
const lookUp = vi.hoisted(() => ({ fails: false }));
vi.mock('./data/store', async (importActual) => {
  const actual = await importActual<typeof import('./data/store')>();
  return {
    ...actual,
    useStoreActions: () => {
      const actions = actual.useStoreActions();
      if (!lookUp.fails) return actions;
      return { ...actions, previewGroup: async () => ({ ok: false, error: 'Try again.' }) };
    },
  };
});
vi.mock('./data/supabaseClient', () => ({ supabase: null }));

const manifest = () => document.querySelector('link[rel="manifest"]')!.getAttribute('href');
const address = () => window.location.pathname + window.location.search;
const heading = () => screen.getByRole('heading', { level: 1 });
const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

/** Opens the app at an address, as a fresh page. */
async function open(path: string) {
  sessionStorage.clear();
  await reload(path);
}
async function reload(path = address()) {
  vi.resetModules();
  window.history.replaceState(null, '', path);
  document.head.innerHTML = '<link rel="manifest" href="/manifest.webmanifest" />';
  document.body.innerHTML = '<div id="root"></div>';
  await act(async () => void (await import('./main')));
}

/** Makes localStorage and sessionStorage refuse reads and writes, as some private browsing does. */
function blockStorage() {
  const refuse = () => {
    throw new DOMException('denied', 'SecurityError');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
}

beforeEach(() => {
  phone.context = 'ios-safari';
  phone.ios = true;
  account.userId = null;
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('in Safari, while adding the icon', () => {
  it('keeps the invite in the address, with a manifest that uses that address', async () => {
    await open(`/?join=${CODE.toLowerCase()}`);
    expect(heading()).toHaveTextContent('You’re invited!');
    expect(address()).toBe(`/?join=${CODE}`);
    expect(manifest()).toBe('/invite.webmanifest');
    await reload();
    expect(address()).toBe(`/?join=${CODE}`);
    expect(manifest()).toBe('/invite.webmanifest');
  });

  it('uses the usual icon without an invite, or with a made-up one', async () => {
    for (const path of ['/', '/?join=CALL-555-0100']) {
      await open(path);
      expect(address()).toBe('/');
      expect(manifest()).toBe('/manifest.webmanifest');
    }
  });

  it('goes back to the usual icon after choosing to stay in Safari', async () => {
    await open(`/?join=${CODE}`);
    await click('Join in Safari instead');
    await click('Continue in Safari');
    expect(address()).toBe('/');
    expect(manifest()).toBe('/manifest.webmanifest');
  });

  it('never carries a shared result into the icon along with the invite', async () => {
    await open(`/?title=Wordle&text=Wordle+1234&url=example&join=${CODE}`);
    expect(address()).toBe(`/?join=${CODE}`);
    expect(manifest()).toBe('/invite.webmanifest');
  });

  it('still carries the invite when storage is blocked, even after a reload', async () => {
    blockStorage();
    await open(`/?join=${CODE}`);
    await reload();
    expect(heading()).toHaveTextContent('You’re invited!');
    expect(address()).toBe(`/?join=${CODE}`);
  });

  it('takes the invite out of the address for someone already signed in', async () => {
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
    expect(address()).toBe('/');
    expect(manifest()).toBe('/manifest.webmanifest');
  });

  it('leaves Android as it was', async () => {
    phone.context = 'android';
    phone.ios = false;
    await open(`/?join=${CODE}`);
    expect(address()).toBe('/');
    expect(manifest()).toBe('/manifest.webmanifest');
  });
});

describe('opened from the icon', () => {
  beforeEach(() => {
    phone.context = 'standalone';
  });

  it('is already invited on the name step', async () => {
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('You’re invited!');
    expect(screen.getByRole('status')).toHaveTextContent(CODE);
    expect(screen.queryByRole('button', { name: 'Paste invite' })).toBeNull();
  });

  it('keeps the invite if they tap Change, then close the app', async () => {
    await open(`/?join=${CODE}`);
    await click('Change');
    expect(heading()).toHaveTextContent('Welcome to Brag Board');
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('You’re invited!');
  });

  it('keeps the invite if they cancel because the group couldn’t be looked up', async () => {
    account.userId = 'maya';
    lookUp.fails = true;
    await open(`/?join=${CODE}`);
    await click('Find group');
    expect(screen.getByRole('alert')).toHaveTextContent('Try again');
    await click('Cancel');
    lookUp.fails = false;
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
  });

  it('keeps the invite if they cancel joining some other group by hand', async () => {
    await open(`/?join=${CODE}`);
    await click('Change');
    const onInviteDone = vi.fn();
    const { App } = await import('./App');
    const { StoreProvider } = await import('./data/store');
    const { sampleState } = await import('./data/sampleData');
    const { render } = await import('@testing-library/react');
    document.body.innerHTML = '';
    const state = { ...sampleState(), groups: [] };
    render(
      <StoreProvider initialState={state}>
        <App onInviteDone={onInviteDone} />
      </StoreProvider>,
    );
    await click(/^Join/);
    await click('Cancel');
    expect(onInviteDone).not.toHaveBeenCalled();
  });

  it('passes on a code that can’t be right, for the Join screen to say so', async () => {
    account.userId = 'maya';
    await open('/?join=NOPE');
    expect(heading()).toHaveTextContent('Join a group');
  });

  it('asks to join until they answer, then never again', async () => {
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
    // The app was closed before they answered.
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
    await click('Cancel');
    await open(`/?join=${CODE}`);
    expect(screen.queryByRole('heading', { name: 'Join a group' })).toBeNull();
  });

  it('doesn’t ask again after joining', async () => {
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    await click('Find group');
    await click(/^(Join|Go to) /);
    await open(`/?join=${CODE}`);
    expect(screen.queryByRole('heading', { name: 'Join a group' })).toBeNull();
  });

  it('only fills in the code: nothing is looked up or joined without a tap', async () => {
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    expect(screen.getByLabelText('Invite link or code')).toHaveValue(CODE);
    expect(screen.getByRole('button', { name: 'Find group' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^(Join|Go to) / })).toBeNull();
  });

  it('with storage blocked, Cancel still leaves, and the invite comes back next time', async () => {
    account.userId = 'maya';
    blockStorage();
    await open(`/?join=${CODE}`);
    await click('Cancel');
    expect(screen.queryByRole('heading', { name: 'Join a group' })).toBeNull();
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
  });

  it('still takes a different invite', async () => {
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    await click('Cancel');
    await open(`/?join=${OTHER_CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
  });

  it('lets the same link be opened again on Android, where links open the app', async () => {
    phone.ios = false;
    account.userId = 'maya';
    await open(`/?join=${CODE}`);
    await click('Cancel');
    await open(`/?join=${CODE}`);
    expect(heading()).toHaveTextContent('Join a group');
  });
});

it('keeps the two manifests the same, apart from where they open', () => {
  const read = (name: string) => JSON.parse(readFileSync(`public/${name}`, 'utf8')) as Record<string, unknown>;
  const { start_url, share_target, ...rest } = read('manifest.webmanifest');
  expect(start_url).toBe('/');
  expect(share_target).toBeDefined();
  expect(read('invite.webmanifest')).toEqual(rest);
});
