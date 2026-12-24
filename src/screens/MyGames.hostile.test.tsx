// Hostile game names, group names and results on the My games screens show as
// plain text: no elements, no links, nothing run.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider } from '../data/store';
import type { AppState } from '../data/types';
import { localDay } from '../lib/dates';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const EVIL_GAME = '<img src=x onerror=window.__xss=1>';
const EVIL_GROUP = '<svg onload=window.__xss=1>';
const EVIL_TEXT = `Evil #7 score 50\n<script>window.__xss=1</script>\n<a href="javascript:alert(1)">win</a>`;

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });

function hostileState(groupCount: number): AppState {
  const s = sampleState(localDay());
  return {
    ...s,
    groups: s.groups.slice(0, groupCount).map((g, i) => ({ ...g, name: `${EVIL_GROUP}${i}`, gameIds: ['wordle'] })),
    customGames: [
      { id: 'evil', name: EVIL_GAME, direction: 'higher', matchText: 'Evil #', scoreIndex: 1, puzzleIndex: 0 },
    ],
    myGameIds: ['evil'],
    posts: [],
  };
}

function expectNothingRan(container: HTMLElement) {
  expect(container.querySelector('img[src="x"], svg[onload], script, a[href^="javascript"]')).toBeNull();
  expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
}

async function openMyGames(groupCount: number) {
  const { container } = render(
    <AuthProvider>
      <StoreProvider initialState={hostileState(groupCount)}>
        <App />
      </StoreProvider>
    </AuthProvider>,
  );
  await click(button(/^My games/));
  return container;
}

const gameRow = () => screen.getAllByRole('rowheader').find((th) => th.textContent!.startsWith(EVIL_GAME))!;

it('the grid, the post sheet and one game’s page', async () => {
  const container = await openMyGames(1);
  expect(gameRow()).toBeInTheDocument();
  expect(button(new RegExp('^<svg onload'))).toBeInTheDocument(); // the group menu
  await click(screen.getByLabelText(`Post your ${EVIL_GAME} score`));
  const sheet = screen.getByRole('dialog', { name: 'Post a score' });
  fireEvent.change(within(sheet).getByLabelText('Your shared result'), { target: { value: EVIL_TEXT } });
  expectNothingRan(container);
  await click(within(sheet).getByRole('button', { name: 'Post' }));

  await click(within(gameRow()).getByRole('button'));
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(EVIL_GAME);
  expect(container.querySelector('pre.share')?.textContent).toBe(EVIL_TEXT);
  expectNothingRan(container);

  // One group: its name is on the button, then in the toast.
  await click(button(`Add to ${EVIL_GROUP}0`));
  expect(screen.getByRole('status')).toHaveTextContent(`Added ${EVIL_GAME} to ${EVIL_GROUP}0`);
  expectNothingRan(container);
});

it('the sheet for choosing between groups', async () => {
  const container = await openMyGames(2);
  await click(within(gameRow()).getByRole('button'));
  await click(button('Add to a group'));
  const sheet = screen.getByRole('dialog', { name: `Add ${EVIL_GAME} to` });
  expect(sheet).toHaveTextContent(`${EVIL_GROUP}1`);
  expectNothingRan(container);
});

it('adding a game named with HTML, up to the offer to post', async () => {
  const container = await openMyGames(1);
  await click(button('+ Add a game'));
  fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: '<b>Bold</b> #7\n50' } });
  await click(button('Next'));
  expect(screen.getByRole('radio', { name: /^7 <b>Bold<\/b> #7/ })).toBeInTheDocument();
  await click(screen.getByRole('radio', { name: /^50 / }));
  await click(button('Next'));
  const name = '<iframe src=//evil.example>';
  fireEvent.change(screen.getByLabelText(/Game name/), { target: { value: name } });
  await click(screen.getByRole('radio', { name: /Higher is better/ }));
  await click(button(`Add ${name}`));
  expect(screen.getByRole('dialog', { name: `${name} is added` })).toBeInTheDocument();
  expect(container.querySelector('iframe, .match-text b')).toBeNull();
  await click(button('Not now'));
  expect(screen.getByRole('status')).toHaveTextContent(`Added ${name} to My games`);
  expect(container.querySelector('iframe')).toBeNull();
});
