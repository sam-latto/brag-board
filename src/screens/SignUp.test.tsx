// Sign-up with Supabase: a name, an anonymous account, then the app.
// The Supabase client is replaced with a fake so no network is used.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../data/auth';
import { Root } from '../Root';

type Listener = (event: string, session: { user: { id: string } } | null) => void;

const fake = vi.hoisted(() => {
  const state = {
    listener: null as Listener | null,
    signIn: vi.fn(),
    insert: vi.fn(),
  };
  const client = {
    auth: {
      onAuthStateChange(listener: Listener) {
        state.listener = listener;
        listener('INITIAL_SESSION', null);
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
      signInAnonymously: state.signIn,
    },
    // Only the profile insert is used before the app opens. Loading data stays pending.
    rpc: () => new Promise(() => undefined),
    from: (table: string) =>
      table === 'profiles'
        ? { insert: state.insert, select: () => new Promise(() => undefined) }
        : { select: () => ({ eq: () => new Promise(() => undefined), gte: () => new Promise(() => undefined) }) },
  };
  return { state, client };
});

vi.mock('../data/supabaseClient', () => ({ supabase: fake.client }));

function renderRoot(initialJoin: string | null = null) {
  return render(
    <AuthProvider>
      <Root initialShare={null} initialJoin={initialJoin} />
    </AuthProvider>,
  );
}

const type = (value: string) => fireEvent.change(screen.getByLabelText(/Your name/), { target: { value } });
const submit = async (name: RegExp | string = 'Get started') => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

beforeEach(() => {
  fake.state.signIn.mockReset();
  fake.state.insert.mockReset();
});

describe('sign-up', () => {
  it('asks only for a name: no email or password', () => {
    renderRoot();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Welcome to Brag Board');
    expect(screen.getByLabelText(/Your name/)).toHaveAttribute('maxLength', '20');
    expect(screen.queryByLabelText(/email/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Your account is saved on this phone/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get started' })).toBeDisabled();
    type('   ');
    expect(screen.getByRole('button', { name: 'Get started' })).toBeDisabled();
  });

  it('makes an anonymous account, saves the trimmed name, and only then opens the app', async () => {
    let finishInsert: (value: { error: null }) => void = () => undefined;
    fake.state.signIn.mockImplementation(async () => {
      fake.state.listener?.('SIGNED_IN', { user: { id: 'u1' } });
      return { data: { user: { id: 'u1' } }, error: null };
    });
    fake.state.insert.mockReturnValue(new Promise((resolve) => (finishInsert = resolve)));

    renderRoot();
    type('  Sam  ');
    await submit();

    expect(fake.state.signIn).toHaveBeenCalledTimes(1);
    expect(fake.state.insert).toHaveBeenCalledWith({ id: 'u1', display_name: 'Sam' });
    // Still on sign-up while the name saves, so the app doesn't ask for it again.
    expect(screen.getByRole('button', { name: 'Starting…' })).toBeDisabled();

    await act(async () => finishInsert({ error: null }));
    expect(screen.getByRole('status')).toHaveTextContent('Loading your groups…');
  });

  it('says so when the network refuses more new accounts', async () => {
    fake.state.signIn.mockResolvedValue({ data: { user: null }, error: { status: 429, message: 'rate limit' } });
    renderRoot();
    type('Sam');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Too many new accounts from this network');
    expect(fake.state.insert).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Get started' })).toBeEnabled();
  });

  it('says so when it can’t connect', async () => {
    fake.state.signIn.mockResolvedValue({ data: { user: null }, error: { status: 500, message: 'down' } });
    renderRoot();
    type('Sam');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t get you started');
  });

  it('welcomes someone who opened an invite link', () => {
    renderRoot('7KQ2-M9XD-4HPT');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('You’re invited!');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });

  it('shows a name with markup as typed, never as HTML', () => {
    renderRoot();
    type('<img src=x onerror=alert(1)>');
    expect(screen.getByLabelText(/Your name/)).toHaveValue('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img')).toBeNull();
  });
});
