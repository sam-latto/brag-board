// Two accounts on one phone: what one of them did with the Share menu card, the post
// sheet and the posting key must not show for the other. The real Supabase store
// and Root, with a faked Supabase client.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Root } from '../Root';
import { wordleNumber } from '../data/sampleData';
import { localDay } from '../lib/dates';

const fake = vi.hoisted(() => ({ userId: 'alice', key: vi.fn() }));
vi.mock('../data/auth', () => ({
  useAuth: () => ({ mode: 'supabase', ready: true, userId: fake.userId, signUp: vi.fn() }),
}));
vi.mock('../lib/shareMenu', async (importActual) => ({
  ...(await importActual<typeof import('../lib/shareMenu')>()),
  canUseShareMenu: () => true,
}));
vi.mock('../data/supabaseClient', () => {
  const joined = '2026-12-01T00:00:00Z';
  const tables: Record<string, unknown[]> = {
    profiles: [
      { id: 'alice', display_name: 'Alice' },
      { id: 'bob', display_name: 'Bob' },
    ],
    groups: [
      {
        id: 'g1',
        name: 'Crew',
        invite_code: 'ABCDEFGHJK',
        created_by: 'alice',
        group_members: [
          { member_id: 'alice', joined_at: joined },
          { member_id: 'bob', joined_at: joined },
        ],
        group_games: [{ game_id: 'wordle', position: 0 }],
      },
    ],
  };
  return {
    supabase: {
      from: (table: string) => {
        const answer = Promise.resolve({ data: tables[table] ?? [], error: null });
        const query = { select: () => query, eq: () => query, gte: () => query, then: answer.then.bind(answer) };
        return query;
      },
      rpc: (name: string) =>
        name === 'my_posting_key' ? fake.key(fake.userId) : Promise.resolve({ data: [], error: null }),
    },
  };
});

const NO_KEY = { data: [], error: null };
const USED_KEY = {
  data: [{ last4: '7QXM', created_at: '2026-12-28T12:00:00Z', last_used_at: '2026-12-28T13:00:00Z' }],
  error: null,
};
const WORDLE = `Wordle ${wordleNumber(localDay()).toLocaleString('en-US')} 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛🟨⬛\n🟩🟩🟩🟩🟩`;

const root = () => <Root initialShare={null} initialJoin={null} />;
async function openAs(userId: string) {
  fake.userId = userId;
  const page = render(root());
  await screen.findByRole('button', { name: 'Post a score' });
  return page;
}
async function switchTo(userId: string, page: ReturnType<typeof render>) {
  fake.userId = userId;
  await act(async () => page.rerender(root()));
  await screen.findByRole('button', { name: 'Post a score' });
}
const click = async (name: string | RegExp, inside: HTMLElement = document.body) => {
  await act(async () => {
    fireEvent.click(within(inside).getByRole('button', { name }));
  });
};
const card = () => screen.queryByRole('complementary', { name: 'Post from the Share menu' });

beforeEach(() => {
  localStorage.clear();
  fake.key.mockReset().mockResolvedValue(NO_KEY);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('one account being connected doesn’t hide the card from the other', async () => {
  fake.key.mockImplementation(async (userId: string) => (userId === 'alice' ? USED_KEY : NO_KEY));
  const page = await openAs('alice');
  expect(card()).toBeNull();
  await switchTo('bob', page);
  expect(card()).toHaveTextContent('Post from a game’s Share menu');
});

it('ignores the old account’s answer when it comes after the switch', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  let answerAlice!: (row: unknown) => void;
  fake.key.mockImplementation((userId: string) =>
    userId === 'alice' ? new Promise((resolve) => (answerAlice = resolve)) : Promise.resolve(NO_KEY),
  );
  fake.userId = 'alice';
  const page = render(root());
  await act(() => vi.advanceTimersByTimeAsync(2100));
  vi.useRealTimers();
  await switchTo('bob', page);
  await act(async () => answerAlice(USED_KEY));
  expect(card()).toBeInTheDocument();
});

it('“Not now” closes the card for that account only', async () => {
  const page = await openAs('alice');
  await click('Not now', card()!);
  await switchTo('bob', page);
  expect(screen.queryByRole('dialog', { name: 'Set it up any time' })).toBeNull();
  expect(card()).toBeInTheDocument();
  await switchTo('alice', page);
  expect(card()).toBeNull();
});

it('a score held during setup is dropped with its account', async () => {
  const page = await openAs('alice');
  await click('Post a score');
  const sheet = () => screen.getByRole('dialog', { name: 'Post a score' });
  fireEvent.change(within(sheet()).getByRole('textbox'), { target: { value: WORDLE } });
  await click('Set it up', sheet());
  expect(screen.getByRole('button', { name: 'Your score' })).toBeInTheDocument();

  await switchTo('bob', page);
  expect(screen.queryByRole('dialog')).toBeNull();
  await click('Post a score');
  expect(within(sheet()).getByRole('textbox')).toHaveValue('');
});
