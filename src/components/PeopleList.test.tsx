// The group page's people list: removing people (starter only), the confirm
// sheet, the Removed list and Let back in. Sample mode: Maya (the sample person)
// started Lunch Crew; Rosa started Family.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider, useAppState } from '../data/store';
import type { AppState } from '../data/types';
import { localDay } from '../lib/dates';
import { GroupSettings } from '../screens/GroupSettings';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const TODAY = localDay();
const EVIL = '<img src=x onerror="window.__xss=1">';

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

/** The group page, reading the group from the store so it updates after changes. */
function GroupPage({ groupId }: { groupId: string }) {
  const group = useAppState().groups.find((g) => g.id === groupId);
  return group ? <GroupSettings group={group} onDone={() => {}} onLeft={() => {}} /> : <p>Gone</p>;
}

async function renderPage(groupId: string, state: AppState = sampleState(TODAY)) {
  const view = render(
    <StoreProvider initialState={state}>
      <GroupPage groupId={groupId} />
    </StoreProvider>,
  );
  await act(async () => {}); // let the Removed list load
  return view;
}

/** People's, not "Remove games": theirs go on to say who they are ("Remove Leo. Joined…"). */
const removeButtons = () => screen.queryAllByRole('button', { name: /^Remove .+\./ });
/** The line above the list. The games have a message area of their own. */
const peopleStatus = () => screen.getAllByRole('status')[0];
const peopleNames = () =>
  within(screen.getAllByRole('list')[0]!)
    .getAllByRole('listitem')
    .map((li) => li.querySelector('.name')?.firstChild?.textContent);

async function removeVia(name: string, newCode = false) {
  await click(screen.getByRole('button', { name: new RegExp(`^Remove ${name}\\.`) }));
  const sheet = screen.getByRole('dialog');
  if (newCode) await click(within(sheet).getByRole('checkbox', { name: /Also make a new invite link/ }));
  await click(within(sheet).getByRole('button', { name: `Remove ${name}` }));
}

describe('who sees Remove', () => {
  it('the starter sees Remove for everyone but themselves', async () => {
    await renderPage('lunch-crew');
    const labels = removeButtons().map((b) => b.getAttribute('aria-label')!.split('.')[0]);
    expect(labels).toEqual(['Remove Jonas', 'Remove Priya', 'Remove Leo', 'Remove Ana']);
    expect(screen.queryByRole('button', { name: /^Remove Maya/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/can remove people\./)).not.toBeInTheDocument();
  });

  it('others see no Remove, and are told who can', async () => {
    await renderPage('family');
    expect(removeButtons()).toEqual([]);
    expect(screen.getByText('Only Rosa, who started Family, can remove people.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Removed' })).not.toBeInTheDocument();
  });

  it('when the starter has left, nobody sees Remove, and no one is named as able to', async () => {
    const s = sampleState(TODAY);
    await renderPage('family', {
      ...s,
      groups: s.groups.map((g) => (g.id === 'family' ? { ...g, memberIds: ['maya', 'tomas'] } : g)),
    });
    expect(removeButtons()).toEqual([]);
    expect(screen.queryByText(/can remove people\./)).not.toBeInTheDocument();
  });

  it('a starter who left their own group sees no Remove', async () => {
    const s = sampleState(TODAY);
    // Maya still sees the page through stale state, but is no longer a member.
    await renderPage('lunch-crew', {
      ...s,
      groups: s.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, memberIds: ['jonas', 'priya'] } : g)),
    });
    expect(removeButtons()).toEqual([]);
  });
});

describe('the confirm sheet', () => {
  it('names the person and the group, and Keep closes it without removing', async () => {
    await renderPage('lunch-crew');
    await click(screen.getByRole('button', { name: /^Remove Jonas\./ }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByRole('heading', { name: 'Remove Jonas?' })).toBeInTheDocument();
    expect(within(sheet).getByText(/^The Jonas in Lunch Crew\. Joined /)).toBeInTheDocument();
    expect(
      within(sheet).getByText('Jonas can’t rejoin with the invite link unless you let them back in.'),
    ).toBeInTheDocument();
    await click(within(sheet).getByRole('button', { name: 'Keep Jonas' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(peopleNames()).toContain('Jonas');
  });

  it('removing takes them off the list and shows the Removed list', async () => {
    await renderPage('lunch-crew');
    await removeVia('Jonas');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(peopleNames()).not.toContain('Jonas');
    expect(peopleStatus()).toHaveTextContent('Jonas was removed. Their scores no longer show in Lunch Crew.');
    expect(screen.getByRole('heading', { name: /People/ })).toHaveTextContent('4 in Lunch Crew');
    expect(screen.getByRole('heading', { name: 'Removed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Let Jonas back in' })).toBeInTheDocument();
  });

  it('keeps the invite code unless the new-link box is ticked', async () => {
    await renderPage('lunch-crew');
    await removeVia('Jonas');
    expect(screen.getByText('7KQ2-M9XD-4HPT')).toBeInTheDocument();
    await removeVia('Priya', true);
    expect(screen.queryByText('7KQ2-M9XD-4HPT')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Invite code /).textContent).toMatch(
      /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/,
    );
  });
});

describe('Let back in', () => {
  it('takes them off the Removed list, says they can rejoin, and doesn’t add them', async () => {
    await renderPage('lunch-crew');
    await removeVia('Jonas');
    await click(screen.getByRole('button', { name: 'Let Jonas back in' }));
    expect(peopleStatus()).toHaveTextContent('Jonas can join again with the invite link.');
    expect(screen.queryByRole('heading', { name: 'Removed' })).not.toBeInTheDocument();
    expect(peopleNames()).not.toContain('Jonas');
  });
});

describe('untrusted names', () => {
  it('renders HTML-like names and group names as text, in the list and the sheet', async () => {
    const s = sampleState(TODAY);
    const state: AppState = {
      ...s,
      members: s.members.map((m) => (m.id === 'jonas' ? { ...m, name: EVIL } : m)),
      groups: s.groups.map((g) => (g.id === 'lunch-crew' ? { ...g, name: '<b>Crew</b>' } : g)),
    };
    const { container } = await renderPage('lunch-crew', state);
    expect(peopleNames()).toContain(EVIL);
    await click(screen.getByRole('button', { name: (n) => n.startsWith(`Remove ${EVIL}.`) }));
    expect(within(screen.getByRole('dialog')).getByRole('heading')).toHaveTextContent(`Remove ${EVIL}?`);
    expect(screen.getByText(`The ${EVIL} in <b>Crew</b>.`, { exact: false })).toBeInTheDocument();
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: `Remove ${EVIL}` }));
    expect(screen.getByRole('button', { name: `Let ${EVIL} back in` })).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b:not(.tick b)')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });
});

describe('in the app', () => {
  it('the group menu opens the group page, and a removed person leaves the board', async () => {
    render(
      <AuthProvider>
        <StoreProvider initialState={sampleState(TODAY)}>
          <App initialShare={null} initialJoin={null} />
        </StoreProvider>
      </AuthProvider>,
    );
    const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');
    expect(headers().some((h) => h.includes('Jonas'))).toBe(true);
    await click(screen.getByRole('button', { name: 'Group settings' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Group settings');
    await removeVia('Jonas');
    await click(screen.getByRole('button', { name: 'Lunch Crew' }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(headers().some((h) => h.includes('Jonas'))).toBe(false);
    expect(screen.getByText('4 people', { selector: '.count' })).toBeInTheDocument();
  });

  it('in a group someone else started, the group page has no Remove', async () => {
    render(
      <AuthProvider>
        <StoreProvider initialState={sampleState(TODAY)}>
          <App initialShare={null} initialJoin={null} />
        </StoreProvider>
      </AuthProvider>,
    );
    await click(screen.getByRole('button', { name: /^Family/ }));
    await click(screen.getByRole('button', { name: 'Group settings' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Group settings');
    expect(screen.getByText('Family. Started by Rosa.')).toBeInTheDocument();
    expect(removeButtons()).toEqual([]);
    expect(screen.getByText('Only Rosa, who started Family, can remove people.')).toBeInTheDocument();
  });
});
