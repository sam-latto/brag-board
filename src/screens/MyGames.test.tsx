// My games, in sample mode as Maya: the day grid, one game's page, adding a
// game without a group, and playing with no group at all.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState } from '../data/types';
import { localDay } from '../lib/dates';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const TODAY = localDay();
const TILE_TRAIL = 'Tile Trail #209\nScore 1310';

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const row = (game: string) => button(new RegExp(`^${game}`)).closest('tr')!;

function renderApp(state: AppState = sampleState(TODAY), initialShare: string | null = null) {
  return render(
    <AuthProvider>
      <StoreProvider initialState={state}>
        <App initialShare={initialShare} />
      </StoreProvider>
    </AuthProvider>,
  );
}

async function openMyGames(state?: AppState) {
  renderApp(state);
  await click(button(/^My games/));
}

function withoutGroups(): AppState {
  const s = sampleState(TODAY);
  return { ...s, groups: [], posts: [] };
}

async function setUpGame(sample = TILE_TRAIL) {
  await click(button('+ Add a game'));
  fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: sample } });
  await click(button('Next'));
}

async function addTileTrail() {
  await setUpGame();
  await click(button('1310, number 2 of 2'));
  await click(button('209, number 1 of 2'));
  await click(button('Next'));
  await click(screen.getByRole('radio', { name: /Higher is better/ }));
  await click(button('Add Tile Trail'));
}

describe('the page', () => {
  it('opens from the group menu and goes back to a group', async () => {
    renderApp();
    expect(screen.getByLabelText('Switch group. Showing Lunch Crew')).toBeInTheDocument();
    expect(button(/^My games/)).toHaveTextContent('Just you');
    await click(button(/^My games/));
    expect(screen.getByLabelText('Switch group. Showing My games')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Group settings' })).not.toBeInTheDocument();
    await click(button(/^Family/));
    expect(screen.getByLabelText('Switch group. Showing Family')).toBeInTheDocument();
  });

  it('shows only my scores by day, with the best marked and fails in words', async () => {
    await openMyGames();
    const days = screen.getAllByRole('columnheader').map((h) => h.textContent);
    expect(days).toHaveLength(16); // the game, today and 14 days back
    expect(days[1]).toBe('Today');
    const cells = within(row('Wordle')).getAllByRole('cell');
    expect(cells.slice(0, 6).map((c) => c.textContent)).toEqual([
      '4/6',
      '4/6',
      '3/6best',
      'X/6fail',
      '5/6',
      '—didn’t play',
    ]);
    expect(within(row('Contexto')).getByText('Gave up').closest('td')).toHaveTextContent(/^Gave up$/);
    // Jonas plays PaintSwirl and Maya hasn't.
    expect(screen.queryByText('PaintSwirl')).not.toBeInTheDocument();
  });
});

describe('one game', () => {
  it('lists my results newest first and goes back', async () => {
    await openMyGames();
    await click(button(/^Wordle/));
    const results = within(screen.getByRole('list', { name: 'Your Wordle results, newest first' })).getAllByRole(
      'listitem',
    );
    expect(results).toHaveLength(5);
    expect(results[0]).toHaveTextContent(/^Today/);
    expect(results[2]).toHaveTextContent('best');
    // Both of Maya's groups play Wordle.
    expect(screen.queryByRole('button', { name: /^Add to/ })).not.toBeInTheDocument();
    await click(button('My games'));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('adds a game to a group that doesn’t play it', async () => {
    await openMyGames();
    await click(button(/^Krillion/));
    expect(screen.getByText('On Lunch Crew’s board')).toBeInTheDocument();
    await click(button('Add to a group'));
    const sheet = screen.getByRole('dialog', { name: 'Add Krillion to' });
    expect(sheet).toHaveTextContent('Everyone in the group will see it, with your scores from the last 14 days.');
    await click(within(sheet).getByRole('checkbox', { name: /Family/ }));
    await click(within(sheet).getByRole('button', { name: 'Add to Family' }));
    expect(screen.getByRole('status')).toHaveTextContent('Added Krillion to Family');
    expect(screen.queryByText('On Lunch Crew’s board')).not.toBeInTheDocument();
  });
});

describe('adding a game', () => {
  it('offers to post the pasted result, and the score shows on the page', async () => {
    await openMyGames();
    await addTileTrail();
    const sheet = screen.getByRole('dialog', { name: 'Tile Trail is added' });
    await click(within(sheet).getByRole('button', { name: 'Post 1310 for today' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(row('Tile Trail')).getAllByRole('cell')[0]).toHaveTextContent('1310');
  });

  it('without posting, shows the game with Post, which reads its results', async () => {
    await openMyGames();
    await addTileTrail();
    await click(button('Not now'));
    expect(screen.getByRole('status')).toHaveTextContent('Added Tile Trail to My games');
    expect(screen.getByText('Tile Trail has no scores yet.')).toBeInTheDocument();
    await click(button('Post your Tile Trail score'));
    const sheet = screen.getByRole('dialog', { name: 'Post a score' });
    fireEvent.change(within(sheet).getByLabelText('Your shared result'), { target: { value: TILE_TRAIL } });
    await click(within(sheet).getByRole('button', { name: 'Post' }));
    expect(within(row('Tile Trail')).getAllByRole('cell')[0]).toHaveTextContent('1310');
    // It's on no group's board.
    await click(button(/^Lunch Crew/));
    expect(screen.queryByText('Tile Trail')).not.toBeInTheDocument();
  });

  it('a game the library knows is added as it is, or said to be there already', async () => {
    await openMyGames();
    await setUpGame('PaintSwirl #22 — 153/300\n🟩 50   🟥 33   🟨 70\nhttps://paintswirl.com/');
    await click(button('Add PaintSwirl to My games'));
    expect(screen.getByRole('dialog', { name: 'PaintSwirl is added' })).toBeInTheDocument();
    await click(button('Not now'));
    expect(row('PaintSwirl')).toBeInTheDocument();
    await setUpGame('Krillion #155 🦐\n295\n\n🦑🐟🏮⬛🐟🐟🦑');
    expect(screen.getByText(/it’s already in My games/)).toBeInTheDocument();
  });

  it('says when a name is taken, with no list to go back to', async () => {
    await openMyGames();
    await setUpGame();
    await click(button('1310, number 2 of 2'));
    await click(button('209, number 1 of 2'));
    await click(button('Next'));
    fireEvent.change(screen.getByLabelText(/Game name/), { target: { value: 'wordle' } });
    expect(screen.getByRole('alert')).toHaveTextContent('There’s already a game called that. Use another name.');
    expect(screen.queryByRole('button', { name: 'Back to the list' })).not.toBeInTheDocument();
  });
});

describe('with no group', () => {
  it('starts on Welcome, with a way to play alone', async () => {
    renderApp(withoutGroups());
    expect(screen.getByRole('heading', { name: 'Welcome!' })).toBeInTheDocument();
    await click(button('Play on my own for now'));
    expect(screen.getByRole('heading', { name: 'Post your first score' })).toBeInTheDocument();
    expect(screen.getByText('No games yet')).toBeInTheDocument();
    await addTileTrail();
    await click(button('Post 1310 for today'));
    await click(button(/^Tile Trail/));
    expect(screen.queryByText('Not on a group’s board')).not.toBeInTheDocument();
  });

  it('opens on My games to post a result shared into the app', async () => {
    renderApp(withoutGroups(), 'Krillion #155 🦐\n295\n\n🦑🐟🏮⬛🐟🐟🦑');
    await click(within(screen.getByRole('dialog', { name: 'Post a score' })).getByRole('button', { name: 'Post' }));
    expect(within(row('Krillion')).getAllByRole('cell')[0]).toHaveTextContent('295');
  });

  it('can still create or join a group from the menu, and come back', async () => {
    renderApp(withoutGroups());
    await click(button('Play on my own for now'));
    await click(button('+ Create or join a group'));
    expect(button(/^Create a group/)).toBeInTheDocument();
    await click(button('Back'));
    expect(screen.getByText('No games yet')).toBeInTheDocument();
  });
});
