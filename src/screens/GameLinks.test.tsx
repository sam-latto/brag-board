// Links on games people add: the box when adding one, and adding, changing or removing
// one later, in sample mode as Maya (docs/design/game-link-custom.md).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider, type StoreActions } from '../data/store';
import type { AppState, Post } from '../data/types';
import { customGame, type CustomGameRule } from '../games/customGame';
import { localDay } from '../lib/dates';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const override = vi.hoisted(() => ({ actions: {} as Partial<StoreActions> }));
vi.mock('../data/store', async (original) => {
  const store = await original<typeof import('../data/store')>();
  return { ...store, useStoreActions: () => ({ ...store.useStoreActions(), ...override.actions }) };
});
afterEach(() => {
  override.actions = {};
});

const TODAY = localDay();
const RULE: CustomGameRule = {
  id: 'chainle',
  name: 'Chainle',
  direction: 'higher',
  matchText: 'Chainle #',
  scoreIndex: 1,
  puzzleIndex: 0,
};
const RESULT = 'Chainle #126 · 2,953 🔗\nBeat 35% of players\nhttps://chainle.io/s/9?r=maya';

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const box = () => screen.getByLabelText(/^Link to the game/);
const type = (value: string) => fireEvent.change(box(), { target: { value } });

function post(memberId: string, text = RESULT): Post {
  const result = customGame(RULE).parse(text, new Date())!;
  return { id: `p-${memberId}`, memberId, day: TODAY, postedAt: new Date().toISOString(), text, result };
}

/** Lunch Crew plays Chainle, which Maya added unless `mine` is false. */
function withChainle({
  url,
  mine = true,
  posts = [],
}: { url?: string; mine?: boolean; posts?: Post[] } = {}): AppState {
  const s = sampleState(TODAY);
  return {
    ...s,
    customGames: [{ ...RULE, url }],
    addedGameIds: mine ? ['chainle'] : [],
    myGameIds: [...s.myGameIds, 'chainle'],
    groups: s.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, gameIds: ['chainle', ...g.gameIds] } : g)),
    posts: [...s.posts, ...posts],
  };
}

async function openApp(state: AppState) {
  render(
    <AuthProvider>
      <StoreProvider initialState={state}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
}
async function openChainle(state: AppState) {
  await openApp(state);
  await click(button(/^Chainle/));
}

describe('adding a game', () => {
  async function toStep3(sample: string) {
    await openApp(sampleState(TODAY));
    await click(button(/^My games/));
    await click(button('+ Add a game'));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: sample } });
    await click(button('Next'));
    await click(screen.getAllByRole('radio')[1]!);
    await click(button('Next'));
    await click(screen.getByRole('radio', { name: /Higher is better/ }));
  }

  it('fills in only the site from the result, and gives the new game Play', async () => {
    await toStep3(RESULT);
    expect(box()).toHaveValue('https://chainle.io');
    expect(screen.getByText(/This is just the site from your result/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Try it, opens chainle.io outside Brag Board' })).toHaveAttribute(
      'href',
      'https://chainle.io/',
    );
    await click(button('Add Chainle'));
    await click(screen.getByRole('button', { name: 'Not now' }));
    const row = button(/^Chainle/);
    expect(row).toHaveTextContent('chainle.io');
    const play = within(row.closest('tr')!).getByRole('link', {
      name: 'Play Chainle, opens chainle.io outside Brag Board',
    });
    expect(play).toHaveAttribute('href', 'https://chainle.io/');
    expect(play).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('can be left empty', async () => {
    await toStep3('Tile Trail #209\nScore 1310');
    expect(box()).toHaveValue('');
    expect(screen.getByText(/^Your result has no link in it/)).toBeInTheDocument();
    await click(button('Add Tile Trail'));
    await click(screen.getByRole('button', { name: 'Not now' }));
    expect(button(/^Tile Trail/).closest('tr')).not.toContainElement(
      screen.queryByRole('link', { name: /Tile Trail/ }),
    );
  });

  it('won’t add a game with a bad link, and points to the box', async () => {
    await toStep3(RESULT);
    type('javascript:alert(1)');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); // not while typing
    expect(screen.queryByRole('link', { name: /Try it/ })).not.toBeInTheDocument();
    await click(button('Add Chainle'));
    expect(screen.getByRole('alert')).toHaveTextContent('That link won’t work here.');
    expect(box()).toHaveFocus();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
    type('http://chainle.io');
    fireEvent.blur(box());
    expect(screen.getByRole('alert')).toHaveTextContent('Try https://chainle.io.');
  });

  it('forgets a typed link when a different result is pasted', async () => {
    await toStep3(RESULT);
    type('https://typed.example');
    await click(button('Change the score'));
    await click(button('Next'));
    expect(box()).toHaveValue('https://typed.example');
    await click(button('Back'));
    await click(button('Back'));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: 'Tile Trail #209\n1310' } });
    await click(button('Next'));
    await click(screen.getAllByRole('radio')[1]!);
    await click(button('Next'));
    expect(box()).toHaveValue('');
  });
});

describe('a game’s page', () => {
  it('lets the person who added the game add the site from their own result', async () => {
    await openChainle(withChainle({ posts: [post('maya')] }));
    await click(button('Add a link'));
    expect(box()).toHaveValue('https://chainle.io');
    await click(button('Save link'));
    expect(screen.getByRole('link', { name: 'Play Chainle, opens chainle.io outside Brag Board' })).toHaveTextContent(
      'Play Chainlechainle.io',
    );
    expect(screen.getByText('Link saved')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never fills in an address from someone else’s result', async () => {
    await openChainle(withChainle({ posts: [post('jonas')] }));
    await click(button('Add a link'));
    expect(box()).toHaveValue('');
    await click(button('Save link'));
    expect(screen.getByRole('alert')).toHaveTextContent('Put in the game’s web address.');
  });

  it('uses my own result even when someone else’s names another site', async () => {
    const theirs = post('jonas', RESULT.replace('chainle.io', 'evil.example'));
    await openChainle(withChainle({ posts: [theirs, post('maya')] }));
    await click(button('Add a link'));
    expect(box()).toHaveValue('https://chainle.io');
  });

  it('shows anyone else no way to add or change a link', async () => {
    await openChainle(withChainle({ mine: false }));
    expect(screen.queryByRole('button', { name: 'Add a link' })).not.toBeInTheDocument();
  });

  it('shows anyone else only Play once there’s a link', async () => {
    await openChainle(withChainle({ mine: false, url: 'https://chainle.io/' }));
    expect(screen.getByRole('link', { name: /^Play Chainle/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change the link' })).not.toBeInTheDocument();
  });

  it('changes a link, and removes it with Undo', async () => {
    await openChainle(withChainle({ url: 'https://wrong.example/' }));
    await click(button('Change the link'));
    expect(box()).toHaveValue('https://wrong.example');
    type('chainle.io/play');
    await click(button('Save link'));
    expect(screen.getByRole('link', { name: /^Play Chainle/ })).toHaveAttribute('href', 'https://chainle.io/play');

    await click(button('Change the link'));
    await click(button('Remove link'));
    expect(button('Add a link')).toBeInTheDocument();
    await click(button('Undo'));
    expect(screen.getByRole('link', { name: /^Play Chainle/ })).toHaveAttribute('href', 'https://chainle.io/play');
  });

  it('keeps the sheet open with the reason when saving fails', async () => {
    const limit = 'You’ve changed links a lot today. Try again tomorrow.';
    override.actions = { setGameLink: vi.fn().mockResolvedValue({ ok: false, error: limit }) };
    await openChainle(withChainle());
    await click(button('Add a link'));
    type('https://chainle.io');
    await click(button('Save link'));
    expect(within(screen.getByRole('dialog')).getByText(limit)).toBeInTheDocument();
    expect(box()).toHaveValue('https://chainle.io');
  });

  it('works from My games too, but never for a built-in game', async () => {
    await openApp(withChainle());
    await click(button(/^My games/));
    await click(button(/^Chainle/));
    expect(button('Add a link')).toBeInTheDocument();
    await click(button('My games'));
    await click(button(/^Wordle/));
    expect(screen.queryByRole('button', { name: /link/ })).not.toBeInTheDocument();
  });
});

it.each([
  'javascript:alert(1)',
  'http://chainle.io/',
  'https://a:b@evil.example/',
  'https://10.0.0.1/',
  'https://x.example:81/',
])('never opens %s, even if it were saved', async (url) => {
  await openChainle(withChainle({ url, mine: false }));
  expect(screen.queryByRole('link', { name: /Chainle/ })).not.toBeInTheDocument();
});

it('names a long site by its end on the board', async () => {
  await openApp(withChainle({ url: 'https://chainle.io.evil.example/' }));
  expect(button(/^Chainle/)).toHaveTextContent('…io.evil.example');
});
