// The setup page once the Shortcut has been used, and a key made on another
// phone. The store is faked so the server's answers can be chosen.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PostingKeyInfo } from '../data/types';
import { ShareMenuSetup } from './ShareMenuSetup';

const fake = vi.hoisted(() => ({
  key: null as PostingKeyInfo | null,
  getPostingKey: vi.fn(),
  setPostingKey: vi.fn(),
}));
vi.mock('../data/store', () => ({
  useAppState: () => ({ currentMemberId: 'me', members: [{ id: 'me', name: 'Maya' }] }),
  useStoreActions: () => ({ getPostingKey: fake.getPostingKey, setPostingKey: fake.setPostingKey }),
}));
vi.mock('../lib/postingKey', async (importActual) => ({
  ...(await importActual<typeof import('../lib/postingKey')>()),
  SHORTCUT_URL: 'https://www.icloud.com/shortcuts/abc123',
}));

const NOW = new Date().toISOString();

beforeEach(() => {
  localStorage.clear();
  fake.getPostingKey.mockReset().mockImplementation(async () => ({ ok: true, postingKey: fake.key }));
  fake.setPostingKey.mockReset().mockResolvedValue({ ok: true });
});

async function renderSetup() {
  await act(async () => {
    render(<ShareMenuSetup backLabel="Profile" onBack={() => undefined} />);
  });
}

describe('once the Shortcut has been used', () => {
  it('says it’s connected and shows how to use it', async () => {
    fake.key = { last4: '7QXM', createdAt: NOW, lastUsedAt: NOW };
    await renderSetup();
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('✓ Connected as Maya. Last used today.');
    expect(screen.getByText('How to use it')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy my key' })).toBeNull();
  });

  it('checks again when the page comes back into view (after the test in Shortcuts)', async () => {
    fake.key = { last4: '7QXM', createdAt: NOW, lastUsedAt: null };
    await renderSetup();
    expect(screen.getByText('Not connected yet')).toBeInTheDocument();
    fake.key = { last4: '7QXM', createdAt: NOW, lastUsedAt: NOW };
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Connected as Maya');
  });
});

describe('a key made on another phone', () => {
  it('can’t be copied here: it suggests a reset', async () => {
    fake.key = { last4: '7QXM', createdAt: NOW, lastUsedAt: NOW };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn() } });
    await renderSetup();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy key' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('isn’t saved on this phone. Reset it');
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });
});

describe('when the server refuses', () => {
  it('says so, and keeps no key on the phone', async () => {
    fake.key = null;
    fake.setPostingKey.mockResolvedValue({ ok: false, error: 'Couldn’t make a posting key. Try again.' });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(async () => {}) } });
    await renderSetup();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy my key' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t make a posting key');
    expect(screen.queryByText('✓ Copied')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('shows a loading error', async () => {
    fake.getPostingKey.mockResolvedValue({ ok: false, error: 'Couldn’t check your posting key. Try again.' });
    await renderSetup();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t check your posting key');
  });
});
