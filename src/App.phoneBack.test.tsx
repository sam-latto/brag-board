// The phone's own Back button or swipe, through the whole app: it goes where the button on screen
// goes, and leaves the app only from a board or My games.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { StoreProvider, type SaveResult } from './data/store';
import { startPhoneBack } from './lib/phoneBack';

const device = vi.hoisted(() => ({ ios: false }));
vi.mock('./lib/installContext', async (importActual) => ({
  ...(await importActual<typeof import('./lib/installContext')>()),
  isIos: () => device.ios,
}));
vi.mock('./lib/postingKey', async (importActual) => ({
  ...(await importActual<typeof import('./lib/postingKey')>()),
  SHORTCUT_URL: 'https://www.icloud.com/shortcuts/abc123',
}));
// Lets a test hold a removal open. Otherwise the sample store's is used.
const override = vi.hoisted(() => ({ remove: null as null | (() => Promise<SaveResult>) }));
vi.mock('./data/store', async (importActual) => {
  const actual = await importActual<typeof import('./data/store')>();
  return {
    ...actual,
    useStoreActions: () => {
      const actions = actual.useStoreActions();
      return {
        ...actions,
        removeGroupGames: override.remove ?? actions.removeGroupGames,
        removeMember: override.remove ?? actions.removeMember,
      };
    },
  };
});

/** How many times Back can be pressed before it leaves the app. */
const depth = () => (window.history.state as { backDepth?: number } | null)?.backDepth ?? 0;
const settledAt = (expected: number) => waitFor(() => expect(depth()).toBe(expected));

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(button(name));
  });
const phoneBack = () => act(async () => window.history.back());
const title = (name: string | RegExp) => screen.findByRole('heading', { name });
const board = () => screen.findByRole('table', { name: /scores for/ });
const groupHistory = () => screen.findByRole('table', { name: /’s history/ });
const gameHistory = () => screen.findByRole('heading', { name: 'Day by day' });

const open = (props: Parameters<typeof App>[0] = {}) =>
  render(
    <StoreProvider>
      <App {...props} />
    </StoreProvider>,
  );
const openGroupSettings = async () => {
  await press(/^Your profile/);
  await press('Lunch Crew group settings');
  await title('Group settings');
};

beforeAll(startPhoneBack);
beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()));
afterEach(async () => {
  cleanup();
  device.ios = false;
  override.remove = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await settledAt(0);
});

it('goes back from the group’s history to the board', async () => {
  open();
  await press('History');
  await groupHistory();
  await settledAt(1);
  await phoneBack();
  await board();
  await settledAt(0);
});

it('goes back one step at a time from a day in a game’s history', async () => {
  open();
  await press('History');
  await press(/^Wordle/);
  await gameHistory();
  await settledAt(2);
  await act(async () => {
    fireEvent.click(document.querySelector('.day-btn')!);
  });
  await settledAt(3);
  // Another game's day: that game's history is what's under it.
  await press(/^NYT Mini/);
  await settledAt(3);
  await phoneBack();
  expect(await gameHistory()).toBeVisible();
  expect(await title('NYT Mini')).toBeInTheDocument();
  await settledAt(2);
  await phoneBack();
  await groupHistory();
  await settledAt(1);
  await phoneBack();
  await board();
});

it('goes back from a game’s history to the game, if that’s where they came from', async () => {
  open();
  await press(/^Wordle/);
  await settledAt(1);
  await press('History');
  await gameHistory();
  await settledAt(2);
  await phoneBack();
  await screen.findByRole('list', { name: /^Wordle results/ });
  await settledAt(1);
  await phoneBack();
  await board();
});

it('stays in step when people use the buttons on screen instead', async () => {
  open();
  await press('History');
  await press(/^Wordle/);
  await settledAt(2);
  await press('Scores');
  await screen.findByRole('list', { name: /^Wordle results/ });
  await settledAt(1);
  await phoneBack();
  await board();
  await settledAt(0);
});

it('closes the post sheet, and leaves the screen under it', async () => {
  open();
  await press('History');
  await press('Post a score');
  await settledAt(2);
  await phoneBack();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await groupHistory();
  await settledAt(1);
});

it('goes back through your profile and changing your name', async () => {
  open();
  await press(/^Your profile/);
  await settledAt(1);
  await press(/change|edit/i);
  await title('Change your display name');
  await settledAt(2);
  await phoneBack();
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Change your display name' })).toBeNull());
  await settledAt(1);
  await phoneBack();
  await board();
});

it('goes back through each step of creating a group, keeping what was typed', async () => {
  open();
  await act(async () => {
    fireEvent.click(document.querySelector('.switcher > summary')!);
  });
  await press(/create or join/i);
  await settledAt(1);
  await press(/create a group|create/i);
  await title('Name your group');
  await settledAt(2);
  fireEvent.change(screen.getByLabelText(/Group name/), { target: { value: 'Golf' } });
  await press('Next: pick games');
  await title('Pick your games');
  await settledAt(3);
  await phoneBack();
  await title('Name your group');
  expect(screen.getByLabelText(/Group name/)).toHaveValue('Golf');
  await settledAt(2);
  await phoneBack();
  await settledAt(1);
  await phoneBack();
  await board();
});

it('goes back through adding a new game to a group, one step at a time, keeping what was entered', async () => {
  const sample = 'Zorple 12\nScore: 345';
  open();
  await openGroupSettings();
  await settledAt(1);
  await press('+ Add a game');
  await title('Add games');
  await settledAt(2);
  await press('+ Add a game that isn’t listed');
  await title('Add a new game');
  await settledAt(3);
  fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: sample } });
  await press('Next');
  await title('Which number is your score?');
  await settledAt(4);
  fireEvent.click(screen.getByRole('radio', { name: /345/ }));
  await press('Next');
  await title('Name and rules');
  await settledAt(5);

  await phoneBack();
  await title('Which number is your score?');
  expect(screen.getByRole('radio', { name: /345/ })).toBeChecked();
  await settledAt(4);
  await phoneBack();
  await title('Add a new game');
  expect(screen.getByLabelText('A shared result')).toHaveValue(sample);
  await settledAt(3);
  await phoneBack();
  await title('Add games');
  await settledAt(2);
  await phoneBack();
  await title('Group settings');
  await settledAt(1);
  await phoneBack();
  await board();
});

it('turns down an invite link once, and goes to the board', async () => {
  const onInviteDone = vi.fn();
  open({ initialJoin: 'B00K-C1VB-2026', onInviteDone });
  await title('Join a group');
  await settledAt(1);
  await phoneBack();
  await board();
  expect(onInviteDone).toHaveBeenCalledTimes(1);
});

it('leaves nothing to go back to after joining from an invite link', async () => {
  open({ initialJoin: 'B00K-C1VB-2026' });
  await settledAt(1);
  await press('Find group');
  await press('Join Book Club');
  await board();
  await settledAt(0);
});

it.each([
  {
    what: 'games',
    pick: async () => {
      await press('Remove games');
      fireEvent.click(screen.getByRole('checkbox', { name: 'Wordle' }));
      await press('Remove 1 game');
    },
    confirm: 'Yes, remove 1 game',
  },
  { what: 'someone', pick: () => press(/^Remove Leo\./), confirm: 'Remove Leo' },
])('keeps the sheet for removing $what open while it saves, so a failure is seen', async ({ pick, confirm }) => {
  let finish!: (result: SaveResult) => void;
  override.remove = () => new Promise((resolve) => (finish = resolve));
  open();
  await openGroupSettings();
  await pick();
  await settledAt(2);
  /** What a browser sends before Escape, or Back on Android, closes a dialog. False if that was stopped. */
  const cancel = () => screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
  expect(cancel()).toBe(true);
  await press(confirm);

  for (let i = 0; i < 2; i++) {
    await phoneBack();
    await settledAt(2);
    expect(cancel()).toBe(false);
    expect(screen.getByRole('dialog')).toHaveTextContent('Removing…');
  }
  await act(async () => finish({ ok: false, error: 'No connection.' }));
  expect(screen.getByRole('alert')).toHaveTextContent('No connection.');
  expect(cancel()).toBe(true);
  await phoneBack();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await title('Group settings');
  await settledAt(1);
});

it('goes back from the Shortcut’s page to the post sheet, with the score still in it', async () => {
  const result = 'Wordle 1,234 3/6';
  device.ios = true;
  open();
  await press('History');
  await press('Post a score');
  await settledAt(2);
  const box = () => within(screen.getByRole('dialog')).getByRole('textbox');
  fireEvent.change(box(), { target: { value: result } });
  await press('Set it up');
  await title('Post from the Share menu');
  // The post sheet and the history are both still to go back through.
  await settledAt(3);
  await phoneBack();
  await waitFor(() => expect(box()).toHaveValue(result));
  await settledAt(2);
  await phoneBack();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await groupHistory();
  await settledAt(1);
});

it('counts a game’s history and its group’s under the Shortcut’s page', async () => {
  device.ios = true;
  open();
  await press(/^Wordle/);
  await press('History');
  await gameHistory();
  await press('Lunch Crew history');
  await press('Post a score');
  await settledAt(2);
  const box = within(screen.getByRole('dialog')).getByRole('textbox');
  fireEvent.change(box, { target: { value: 'Wordle 1,234 3/6' } });
  await press('Set it up');
  await settledAt(4);
  await phoneBack();
  await screen.findByRole('dialog');
  await settledAt(3);
});

it('goes back two screens for two quick Backs', async () => {
  open();
  await press('History');
  await press(/^Wordle/);
  await settledAt(2);
  // Not in act(), which would hold back the first screen change until after the second Back.
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  // The second starts as soon as the first lands: jsdom would run two started together as one.
  window.addEventListener('popstate', () => window.history.back(), { once: true });
  window.history.back();
  await board();
  await settledAt(0);
});

it('ignores Forward, and Back still works after it', async () => {
  open();
  await press('History');
  await press(/^Wordle/);
  await settledAt(2);
  await phoneBack();
  await settledAt(1);
  const moved = vi.fn();
  window.addEventListener('popstate', moved);
  await act(async () => window.history.forward());
  // Forward, then the app going back to where it was.
  await waitFor(() => expect(moved).toHaveBeenCalledTimes(2));
  window.removeEventListener('popstate', moved);
  await settledAt(1);
  await groupHistory();
  await phoneBack();
  await board();
  await settledAt(0);
});

it('keeps nothing but a number in the browser’s history', async () => {
  const pushed = vi.spyOn(window.history, 'pushState');
  open();
  await press('History');
  await settledAt(1);
  expect(pushed.mock.calls).toEqual([[{ backDepth: 1 }, '']]);
});
