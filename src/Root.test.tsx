// Accounts and groups screens, in sample mode: display name, Welcome,
// create group, invite, join (by link and by code) and leaving from the profile.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthProvider } from './data/auth';
import { sampleState } from './data/sampleData';
import { StoreProvider } from './data/store';
import type { AppState } from './data/types';
import { MAX_GROUP_NAME } from './data/validation';
import { localDay } from './lib/dates';
import { inviteLink, inviteMessage } from './lib/inviteCode';
import { Root } from './Root';

// Sample mode even if a developer has a .env.local with real Supabase keys.
vi.mock('./data/supabaseClient', () => ({ supabase: null }));

const TODAY = localDay();
const CODE_FORMAT = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const WRONG = 'That code doesn’t match a group. Check it and try again.';
const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

function renderApp(state: AppState = sampleState(TODAY), initialJoin: string | null = null) {
  return render(
    <AuthProvider>
      <StoreProvider initialState={state}>
        <App initialShare={null} initialJoin={initialJoin} />
      </StoreProvider>
    </AuthProvider>,
  );
}

function renderRoot(initialJoin: string | null = null, initialShare: string | null = null) {
  return render(
    <AuthProvider>
      <Root initialShare={initialShare} initialJoin={initialJoin} />
    </AuthProvider>,
  );
}

/** Signed in for the first time: no display name, no groups. */
function newcomer(): AppState {
  return { ...sampleState(TODAY), currentMemberId: 'newbie' };
}

/** Maya, with a name but in no groups. */
function mayaWithoutGroups(): AppState {
  const s = sampleState(TODAY);
  return { ...s, groups: s.groups.map((g) => ({ ...g, memberIds: g.memberIds.filter((id) => id !== 'maya') })) };
}

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const heading = () => screen.getByRole('heading', { level: 1 });
const columnHeaders = () => screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');

function expectNoInjectedElements(container: HTMLElement) {
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('img[src="x"]')).toBeNull();
  expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('Root in sample mode', () => {
  it('skips sign-in and shows the grid for the sample person', () => {
    renderRoot();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(columnHeaders()[1]).toContain('Maya (you)');
  });

  it('an invite link (?join=) opens Join, and joining shows the new group', async () => {
    renderRoot('b00k-c1vb-2026');
    expect(heading()).toHaveTextContent('Join a group');
    expect(screen.getByText(/You opened an invite link/)).toBeInTheDocument();
    expect(screen.getByLabelText('Invite link or code')).toHaveValue('B00K-C1VB-2026');

    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByText('Book Club')).toBeInTheDocument();
    expect(screen.getByText('2 people')).toBeInTheDocument();

    await click(screen.getByRole('button', { name: 'Join Book Club' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    const headers = columnHeaders();
    expect(headers[1]).toContain('Maya (you)');
    expect(headers.some((h) => h.includes('Rosa'))).toBe(true);
    expect(headers.some((h) => h.includes('Jonas'))).toBe(true);
    expect(screen.getAllByRole('row')).toHaveLength(1 + 2); // Wordle and Contexto
  });

  it('a join link with markup in it shows as text and joins nothing', async () => {
    const { container } = renderRoot(EVIL.slice(0, 40));
    expect(screen.getByLabelText('Invite link or code')).toHaveValue(EVIL.slice(0, 40));
    expectNoInjectedElements(container);
    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByRole('alert')).toHaveTextContent(WRONG);
    expectNoInjectedElements(container);
  });

  it('a wrong code from a link says so, and Cancel goes to the grid', async () => {
    renderRoot('ZZZZ-ZZZZ-ZZZZ');
    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByRole('alert')).toHaveTextContent(WRONG);
    await click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

describe('first sign-in', () => {
  it('asks for a display name first, then shows Welcome when I have no groups', async () => {
    renderApp(newcomer());
    expect(heading()).toHaveTextContent('What should we call you?');
    expect(screen.getByText(/how you show up on your groups’ leaderboards/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    const input = screen.getByLabelText(/Your name/);
    expect(input).toHaveAttribute('maxLength', '20');
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    type(/Your name/, '   ');
    expect(save).toBeDisabled();
    type(/Your name/, '  Sam  ');
    expect(screen.getByText('3 / 20')).toBeInTheDocument();
    await click(save);

    expect(heading()).toHaveTextContent('Welcome!');
    expect(screen.getByRole('button', { name: /Create a group/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Join a group/ })).toBeInTheDocument();
  });

  it('an invite link waits until the name is picked, then opens Join', async () => {
    renderApp(newcomer(), 'B00K-C1VB-2026');
    expect(heading()).toHaveTextContent('What should we call you?');
    type(/Your name/, 'Sam');
    await click(screen.getByRole('button', { name: 'Save' }));
    expect(heading()).toHaveTextContent('Join a group');
    expect(screen.getByLabelText('Invite link or code')).toHaveValue('B00K-C1VB-2026');
  });
});

describe('Welcome, with no groups', () => {
  it('shows Welcome instead of an empty grid', () => {
    renderApp(mayaWithoutGroups());
    expect(heading()).toHaveTextContent('Welcome!');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back/ })).not.toBeInTheDocument();
  });

  it('joins a group by typing its code', async () => {
    renderApp(mayaWithoutGroups());
    await click(screen.getByRole('button', { name: /Join a group/ }));
    expect(screen.getByText(/Paste the invite link, or type the code/)).toBeInTheDocument();
    const find = screen.getByRole('button', { name: 'Find group' });
    expect(find).toBeDisabled();

    type('Invite link or code', 'not a code');
    await click(find);
    expect(screen.getByRole('alert')).toHaveTextContent(WRONG);

    type('Invite link or code', 'f4mv 2rtb 9kxq');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByText('Family')).toBeInTheDocument();
    expect(screen.getByText('2 people')).toBeInTheDocument();

    await click(screen.getByRole('button', { name: 'Join Family' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(columnHeaders().some((h) => h.includes('Rosa'))).toBe(true);
  });

  it('“Use a different code” goes back to the code box, emptied', async () => {
    renderApp(mayaWithoutGroups(), 'F4MV-2RTB-9KXQ');
    await click(screen.getByRole('button', { name: 'Find group' }));
    await click(screen.getByRole('button', { name: 'Use a different code' }));
    expect(screen.getByLabelText('Invite link or code')).toHaveValue('');
  });

  it('the code box has a length limit', async () => {
    renderApp(mayaWithoutGroups());
    await click(screen.getByRole('button', { name: /Join a group/ }));
    expect(screen.getByLabelText('Invite link or code')).toHaveAttribute('maxLength', '1000');
  });

  it('the code box fits a whole pasted invite message, even with the longest group name', async () => {
    renderApp(mayaWithoutGroups());
    await click(screen.getByRole('button', { name: /Join a group/ }));
    const box = screen.getByLabelText<HTMLInputElement>('Invite link or code');
    const message = `${inviteMessage('W'.repeat(MAX_GROUP_NAME))}\n${inviteLink('F4MV-2RTB-9KXQ')}`;
    // A browser drops line breaks and cuts a paste at maxLength; jsdom doesn't, so do it here.
    fireEvent.change(box, { target: { value: message.replace(/\n/g, '').slice(0, box.maxLength) } });
    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByRole('button', { name: 'Join Family' })).toBeInTheDocument();
  });
});

describe('joining a group I’m already in', () => {
  it('says so and offers to go there instead of joining again', async () => {
    renderApp(sampleState(TODAY), '7KQ2-M9XD-4HPT');
    await click(screen.getByRole('button', { name: 'Find group' }));
    expect(screen.getByText('You’re already in this group.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Join Lunch Crew' })).not.toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Go to Lunch Crew' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('opening a link to my second group shows that group after “Go to”', async () => {
    renderApp(sampleState(TODAY), 'https://bragboard.app/?join=F4MV-2RTB-9KXQ');
    await click(screen.getByRole('button', { name: 'Find group' }));
    await click(screen.getByRole('button', { name: 'Go to Family' }));
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3);
  });
});

describe('creating a group', () => {
  async function startCreate() {
    renderApp(mayaWithoutGroups());
    await click(screen.getByRole('button', { name: /Create a group/ }));
  }

  it('step 1 needs a name, with a length limit and name ideas', async () => {
    await startCreate();
    expect(heading()).toHaveTextContent('Name your group');
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Next: pick games' });
    expect(next).toBeDisabled();
    expect(screen.getByLabelText(/Group name/)).toHaveAttribute('maxLength', '30');
    type(/Group name/, '   ');
    expect(next).toBeDisabled();
    await click(within(screen.getByLabelText('Name ideas')).getByRole('button', { name: 'Roommates' }));
    expect(screen.getByLabelText(/Group name/)).toHaveValue('Roommates');
    expect(next).toBeEnabled();
  });

  it('step 2 searches the library, and creating shows the invite, then the grid', async () => {
    await startCreate();
    type(/Group name/, 'Roommates');
    await click(screen.getByRole('button', { name: 'Next: pick games' }));
    expect(heading()).toHaveTextContent('Pick your games');
    expect(screen.getByText('Step 2 of 2')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(11);

    type('Search games', '  MINI ');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: /NYT Mini/ })).toBeInTheDocument();
    await click(screen.getByRole('checkbox', { name: /NYT Mini/ }));

    type('Search games', 'zzz');
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getByText('No saved game matches “zzz”.')).toBeInTheDocument();

    type('Search games', '');
    await click(screen.getByRole('checkbox', { name: /Wordle/ }));
    expect(screen.getByRole('checkbox', { name: /NYT Mini/ })).toBeChecked(); // kept while searching
    expect(screen.getByRole('button', { name: 'Create group with 2 games' })).toBeEnabled();

    await click(screen.getByRole('button', { name: 'Create group with 2 games' }));
    expect(heading()).toHaveTextContent('Roommates is ready!');
    const code = document.querySelector('.code-display')?.textContent ?? '';
    expect(code).toMatch(CODE_FORMAT);

    await click(screen.getByRole('button', { name: 'Go to Roommates' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(columnHeaders()).toHaveLength(2); // Game, and me
    // Picked order: NYT Mini first, then Wordle.
    const games = screen.getAllByRole('row').slice(1);
    expect(games).toHaveLength(2);
    expect(games[0]).toHaveTextContent('NYT Mini');
    expect(games[1]).toHaveTextContent('Wordle');
  });

  it('Back from step 2 keeps the name', async () => {
    await startCreate();
    type(/Group name/, 'Book Nerds');
    await click(screen.getByRole('button', { name: 'Next: pick games' }));
    await click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText(/Group name/)).toHaveValue('Book Nerds');
  });

  it('Cancel with no groups goes back to Welcome', async () => {
    await startCreate();
    await click(screen.getByRole('button', { name: 'Cancel' }));
    expect(heading()).toHaveTextContent('Welcome!');
  });

  it('a group name with markup shows as text on the invite screen and in the grid', async () => {
    const { container } = renderApp(mayaWithoutGroups());
    await click(screen.getByRole('button', { name: /Create a group/ }));
    const name = '<img src=x onerror=1>';
    type(/Group name/, name);
    await click(screen.getByRole('button', { name: 'Next: pick games' }));
    await click(screen.getByRole('button', { name: 'Create group' }));
    expect(heading()).toHaveTextContent(`${name} is ready!`);
    expectNoInjectedElements(container);
    await click(screen.getByRole('button', { name: `Go to ${name}` }));
    expect(container.textContent).toContain(name);
    expectNoInjectedElements(container);
  });
});

describe('group settings', () => {
  const openSettings = () => click(screen.getByRole('button', { name: 'Group settings' }));

  it('opens from its own button, not the group menu, and shows the code', async () => {
    renderApp();
    const menu = screen.getByLabelText('Switch group. Showing Lunch Crew').closest('details');
    expect(menu?.textContent).not.toContain('Invite');
    await openSettings();
    expect(heading()).toHaveTextContent('Group settings');
    expect(screen.getByText('Lunch Crew. You started it.')).toBeInTheDocument();
    expect(screen.getByText('7KQ2-M9XD-4HPT')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Lunch Crew' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('tapping the current group in the menu only closes it', async () => {
    renderApp();
    await click(screen.getByRole('button', { name: /^Lunch Crew/ }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.queryByText('Group settings', { selector: 'h1' })).not.toBeInTheDocument();
  });

  it('copies a link that opens Join with the same code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderApp();
    await openSettings();
    await click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/?join=7KQ2-M9XD-4HPT`);
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeInTheDocument();
  });

  it('leaving asks first; Keep cancels', async () => {
    renderApp();
    await openSettings();
    await click(screen.getByRole('button', { name: 'Leave Lunch Crew' }));
    expect(screen.getByRole('button', { name: 'Yes, leave' })).toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('button', { name: 'Yes, leave' })).not.toBeInTheDocument();
  });

  it('leaving the group I’m looking at switches to my other group', async () => {
    renderApp();
    await openSettings();
    await click(screen.getByRole('button', { name: 'Leave Lunch Crew' }));
    await click(screen.getByRole('button', { name: 'Yes, leave' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByLabelText('Switch group. Showing Family')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Lunch Crew/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 3); // Family's games
    expect(columnHeaders().some((h) => h.includes('Jonas'))).toBe(false);
  });

  it('leaving my last group shows Welcome', async () => {
    renderApp();
    for (let i = 0; i < 2; i++) {
      await openSettings();
      await click(screen.getByRole('button', { name: /^Leave / }));
      await click(screen.getByRole('button', { name: 'Yes, leave' }));
    }
    expect(heading()).toHaveTextContent('Welcome!');
  });

  it('warns when I’m the last person in a group', async () => {
    const s = sampleState(TODAY);
    renderApp({
      ...s,
      groups: s.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, memberIds: ['maya'] } : g)),
    });
    await openSettings();
    await click(screen.getByRole('button', { name: 'Leave Lunch Crew' }));
    expect(screen.getByRole('button', { name: 'Leave (you’re the last one)' })).toBeInTheDocument();
  });
});

describe('profile', () => {
  async function openProfile(state?: AppState) {
    renderApp(state);
    await click(screen.getByRole('button', { name: 'Your profile, Maya' }));
    expect(heading()).toHaveTextContent('Profile');
  }
  const groupList = () => within(screen.getByRole('list', { name: 'My groups' })).getAllByRole('listitem');

  it('lists my groups, each opening its group settings, with no Leave', async () => {
    await openProfile();
    expect(groupList().map((li) => li.textContent)).toEqual([
      expect.stringContaining('Lunch Crew'),
      expect.stringContaining('Family'),
    ]);
    expect(screen.queryByRole('button', { name: /^Leave/ })).not.toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Family group settings' }));
    expect(heading()).toHaveTextContent('Group settings');
    expect(screen.getByText('Family. Started by Rosa.')).toBeInTheDocument();
  });

  it('edits my display name', async () => {
    await openProfile();
    await click(screen.getByRole('button', { name: 'Edit name' }));
    expect(heading()).toHaveTextContent('Change your display name');
    expect(screen.getByLabelText(/Your name/)).toHaveValue('Maya');
    type(/Your name/, '<b>Maya B</b>');
    await click(screen.getByRole('button', { name: 'Save' }));
    expect(heading()).toHaveTextContent('Profile');
    expect(document.querySelector('.me-name')?.textContent).toBe('<b>Maya B</b>');
    expect(document.querySelector('.me-name b')).toBeNull();
  });

  it('has no sign-out, and says the account is saved on this phone', async () => {
    await openProfile();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(screen.getByText(/Your account is saved on this phone/)).toBeInTheDocument();
  });
});
