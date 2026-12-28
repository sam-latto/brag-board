// "Share Brag Board" on the profile: a link to the app that never carries an invite.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const APP = window.location.origin;
const stub = (name: 'share' | 'clipboard', value: unknown) =>
  Object.defineProperty(navigator, name, { configurable: true, value });

const click = async (name: RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

async function openProfile() {
  render(
    <AuthProvider>
      <StoreProvider initialState={sampleState()}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
  await click(/Your profile/);
}

// Opened from an invite link, to check the invite doesn't come along.
beforeEach(() => window.history.replaceState(null, '', '/?join=7KQ2-M9XD-4HPT'));
afterEach(() => {
  window.history.replaceState(null, '', '/');
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'clipboard');
});

it('opens the Share menu with the app’s address and no invite', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  stub('share', share);
  await openProfile();
  await click(/Share Brag Board/);
  expect(share).toHaveBeenCalledOnce();
  expect(share.mock.calls[0]![0]).toMatchObject({ title: 'Brag Board', url: APP });
  expect(JSON.stringify(share.mock.calls)).not.toMatch(/join|7KQ2|Lunch Crew/);
});

it('does nothing when the Share menu is closed', async () => {
  stub('share', vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError')));
  await openProfile();
  await click(/Share Brag Board/);
  expect(screen.queryByText(/copied|Couldn’t/)).toBeNull();
});

it('copies the link where there’s no Share menu', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  stub('clipboard', { writeText });
  await openProfile();
  await click(/Share Brag Board/);
  expect(writeText).toHaveBeenCalledExactlyOnceWith(APP);
  expect(screen.getByText('✓ Link copied')).toHaveAttribute('role', 'status');
});

it('shows the link when it can’t be copied', async () => {
  stub('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) });
  await openProfile();
  await click(/Share Brag Board/);
  expect(screen.getByText(`Couldn’t copy. The link is ${APP}`)).toBeInTheDocument();
});
