// "Suggested for you" on the profile and the board's weekly card, in sample mode
// (docs/design/profile-v2.md). Sample picks for Maya, in order: Travle, Worldle,
// Waffle (made-up examples), then the built-ins she hasn't posted: Connections,
// Strands, Jinxed, Karman and PaintSwirl. The section shows at most five.
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { SuggestedGames } from '../components/SuggestedGames';
import { AuthProvider } from '../data/auth';
import { sampleState } from '../data/sampleData';
import { StoreProvider, useAppState, useStoreActions } from '../data/store';
import type { AppState } from '../data/types';
import { EXAMPLE_GAMES } from '../games/suggestions';
import { addDays, localDay } from '../lib/dates';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

const TODAY = localDay();
const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

function renderApp(state: AppState = sampleState(TODAY)) {
  return render(
    <AuthProvider>
      <StoreProvider initialState={state}>
        <App initialShare={null} initialJoin={null} />
      </StoreProvider>
    </AuthProvider>,
  );
}

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

async function openProfile() {
  await click(screen.getByRole('button', { name: 'Your profile, Maya' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Profile');
}

const section = () => screen.getByRole('region', { name: 'Suggested for you' });
const cardNames = () =>
  within(section())
    .queryAllByRole('heading', { level: 3 })
    .map((h) => h.textContent);
const boardCard = () => screen.queryByRole('complementary', { name: 'A game you might like' });
const findBoardCard = () => screen.findByRole('complementary', { name: 'A game you might like' });
/** Lets the suggestions load, before checking the card isn't there. */
const settle = () => act(async () => {});

/** Maya without her posts today, so the board card waits. */
function notPostedToday(): AppState {
  const s = sampleState(TODAY);
  return { ...s, posts: s.posts.filter((p) => !(p.memberId === 'maya' && p.day === TODAY)) };
}

/** Maya in Lunch Crew only. */
function oneGroup(): AppState {
  const s = sampleState(TODAY);
  return { ...s, groups: s.groups.map((g) => (g.id === 'family' ? { ...g, memberIds: ['rosa', 'tomas'] } : g)) };
}

const scrollIntoView = vi.fn();
beforeEach(() => {
  localStorage.clear();
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
  delete (window as unknown as { __xss?: number }).__xss;
});

describe('Suggested for you', () => {
  it('comes after My groups', async () => {
    renderApp();
    await openProfile();
    const groups = screen.getByRole('heading', { name: 'My groups' });
    const suggested = screen.getByRole('heading', { name: 'Suggested for you' });
    expect(groups.compareDocumentPosition(suggested) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows two cards, then "Show 3 more"', async () => {
    renderApp();
    await openProfile();
    expect(cardNames()).toEqual(['Travle', 'Worldle']);
    await click(screen.getByRole('button', { name: 'Show 3 more' }));
    expect(cardNames()).toEqual(['Travle', 'Worldle', 'Waffle', 'Connections', 'Strands']);
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).not.toBeInTheDocument();
  });

  it('Not interested hides a card, with Undo in the toast', async () => {
    renderApp();
    await openProfile();
    await click(screen.getByRole('button', { name: 'Not interested in Travle' }));
    expect(cardNames()).toEqual(['Worldle', 'Waffle']);
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Travle hidden');
    await click(within(toast).getByRole('button', { name: 'Undo' }));
    expect(cardNames()).toEqual(['Travle', 'Worldle']);
    expect(screen.queryByText(/hidden\./)).not.toBeInTheDocument();
  });

  it('"1 hidden. Show" lists hidden games, and Show again puts one back in its place', async () => {
    renderApp();
    await openProfile();
    await click(screen.getByRole('button', { name: 'Not interested in Travle' }));
    expect(screen.getByText(/1 hidden\./)).toBeInTheDocument();
    const show = screen.getByRole('button', { name: 'Show' });
    expect(show).toHaveAttribute('aria-expanded', 'false');
    await click(show);
    await click(screen.getByRole('button', { name: 'Show Travle again' }));
    expect(cardNames()).toEqual(['Travle', 'Worldle']);
    expect(screen.queryByText(/hidden\./)).not.toBeInTheDocument();
  });

  it('Add to a group opens a sheet: tick two groups, "Add to 2 groups"', async () => {
    renderApp();
    await openProfile();
    await click(screen.getByRole('button', { name: 'Add Travle to a group' }));
    const sheet = screen.getByRole('dialog', { name: 'Add Travle to' });
    expect(within(sheet).getByRole('button', { name: 'Add' })).toBeDisabled();
    await click(within(sheet).getByRole('checkbox', { name: /Lunch Crew/ }));
    expect(within(sheet).getByRole('button', { name: 'Add to Lunch Crew' })).toBeEnabled();
    await click(within(sheet).getByRole('checkbox', { name: /Family/ }));
    await click(within(sheet).getByRole('button', { name: 'Add to 2 groups' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Added Travle to 2 groups');
    // Both groups play it now, so it's no longer suggested.
    expect(cardNames()).not.toContain('Travle');
    // It's on the board too.
    await click(screen.getByRole('button', { name: 'Lunch Crew' }));
    expect(screen.getAllByRole('rowheader').some((h) => h.textContent?.startsWith('Travle'))).toBe(true);
  });

  it('groups that already play it are ticked, greyed and say "Plays it"', async () => {
    renderApp();
    await openProfile();
    // PaintSwirl is eighth: hiding three brings it into the list.
    for (const name of ['Travle', 'Worldle', 'Waffle'])
      await click(screen.getByRole('button', { name: `Not interested in ${name}` }));
    await click(screen.getByRole('button', { name: 'Show 3 more' }));
    await click(screen.getByRole('button', { name: 'Add PaintSwirl to a group' }));
    const sheet = screen.getByRole('dialog', { name: 'Add PaintSwirl to' });
    const lunch = within(sheet).getByRole('checkbox', { name: /Lunch Crew/ });
    expect(lunch).toBeChecked();
    expect(lunch).toBeDisabled();
    expect(lunch.closest('label')).toHaveTextContent('Plays it');
    const family = within(sheet).getByRole('checkbox', { name: /Family/ });
    expect(family).not.toBeChecked();
    expect(family).toBeEnabled();
    expect(family.closest('label')).not.toHaveTextContent('Plays it');
    await click(family);
    await click(within(sheet).getByRole('button', { name: 'Add to Family' }));
    expect(screen.getByRole('status')).toHaveTextContent('Added PaintSwirl to Family');
  });

  it('in one group, Add adds straight to it', async () => {
    renderApp(oneGroup());
    await openProfile();
    await click(screen.getByRole('button', { name: 'Add Travle to Lunch Crew' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Added Travle to Lunch Crew');
    expect(cardNames()).not.toContain('Travle');
  });

  it('in no group, cards have Try and Not interested but no Add button', async () => {
    const s = sampleState(TODAY);
    const state = { ...s, groups: s.groups.map((g) => ({ ...g, memberIds: g.memberIds.filter((m) => m !== 'maya') })) };
    render(
      <StoreProvider initialState={state}>
        <SuggestedGames />
      </StoreProvider>,
    );
    expect(await screen.findByRole('heading', { level: 3, name: 'Travle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add .* to / })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not interested in Travle' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Try Travle/ })).toBeInTheDocument();
  });
});

describe('the board card', () => {
  it('doesn’t show before I’ve posted today', async () => {
    renderApp(notPostedToday());
    await settle();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(boardCard()).not.toBeInTheDocument();
  });

  it('shows once I’ve posted today, and links to the game’s card in my profile', async () => {
    renderApp();
    const card = await findBoardCard();
    expect(card).toHaveTextContent('Travle: link two countries through their neighbours.');
    await click(within(card!).getByRole('button', { name: 'See it in your profile' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Profile');
    await act(async () => {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    expect(scrollIntoView).toHaveBeenCalled();
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById('idea-example-travle'));
  });

  it('a card for a game further down opens the longer list at it', async () => {
    localStorage.setItem(
      'bragboard.ideas.last.maya',
      JSON.stringify({
        day: addDays(TODAY, -8),
        gameId: 'example-waffle',
        closed: false,
        shown: ['example-travle', 'example-worldle', 'example-waffle'],
      }),
    );
    renderApp();
    expect(await findBoardCard()).toHaveTextContent('Connections:');
    await click(screen.getByRole('button', { name: 'See it in your profile' }));
    expect(cardNames()).toContain('Connections');
  });

  it('the X hides it, and it stays hidden today', async () => {
    const { unmount } = renderApp();
    await findBoardCard();
    await click(screen.getByRole('button', { name: 'Not now, hide this' }));
    expect(boardCard()).not.toBeInTheDocument();
    unmount();
    renderApp();
    await settle();
    expect(boardCard()).not.toBeInTheDocument();
  });

  it('the profile’s switch turns it off', async () => {
    renderApp();
    await findBoardCard();
    await openProfile();
    const toggle = screen.getByRole('switch', { name: 'Show game ideas on the board' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await click(screen.getByRole('button', { name: 'Lunch Crew' }));
    await settle();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(boardCard()).not.toBeInTheDocument();
  });
});

describe('suggestions security', () => {
  function evilState(): AppState {
    const s = sampleState(TODAY);
    // A library game named with markup, under an example pick's id.
    return { ...s, customGames: [{ ...EXAMPLE_GAMES[0]!, name: EVIL }] };
  }

  function expectNoInjectedElements(container: HTMLElement) {
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  }

  it('game names on the board card, profile cards, toast and sheet render as text', async () => {
    const { container } = renderApp(evilState());
    expect(await findBoardCard()).toHaveTextContent(`${EVIL}: link two countries`);
    expectNoInjectedElements(container);
    await openProfile();
    expect(within(section()).getByRole('heading', { level: 3, name: EVIL })).toBeInTheDocument();
    await click(screen.getByRole('button', { name: `Add ${EVIL} to a group` }));
    expect(screen.getByRole('dialog', { name: `Add ${EVIL} to` })).toBeInTheDocument();
    expectNoInjectedElements(container);
    await click(screen.getByRole('button', { name: 'Close' }));
    await click(screen.getByRole('button', { name: `Not interested in ${EVIL}` }));
    expect(screen.getByRole('status')).toHaveTextContent(`${EVIL} hidden`);
    expectNoInjectedElements(container);
  });

  it('Try links are https only and open with noopener noreferrer', async () => {
    renderApp();
    await openProfile();
    await click(screen.getByRole('button', { name: 'Show 3 more' }));
    const links = within(section()).getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) {
      expect(new URL(a.getAttribute('href')!).protocol).toBe('https:');
      expect(a).toHaveAttribute('target', '_blank');
      expect(a.getAttribute('rel')?.split(' ')).toEqual(expect.arrayContaining(['noopener', 'noreferrer']));
    }
  });
});

describe('sample store: adding an example game', () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StoreProvider initialState={sampleState(TODAY)}>{children}</StoreProvider>
  );
  const useBoth = () => ({ state: useAppState(), actions: useStoreActions() });

  it('to a group I’m not in fails, and doesn’t add it to the library', async () => {
    const { result } = renderHook(useBoth, { wrapper });
    let saved: { ok: boolean } | undefined;
    await act(async () => {
      saved = await result.current.actions.addGroupGames('book-club', ['example-travle']);
    });
    expect(saved?.ok).toBe(false);
    expect(result.current.state.customGames.map((g) => g.id)).not.toContain('example-travle');
    expect(result.current.state.groups.find((g) => g.id === 'book-club')?.gameIds).not.toContain('example-travle');
  });

  it('to an unknown group fails the same way', async () => {
    const { result } = renderHook(useBoth, { wrapper });
    await act(async () => {
      await result.current.actions.addGroupGames('no-such-group', ['example-worldle']);
    });
    expect(result.current.state.customGames).toEqual([]);
  });

  it('to my group adds it to the library once', async () => {
    const { result } = renderHook(useBoth, { wrapper });
    await act(async () => {
      await result.current.actions.addGroupGames('lunch-crew', ['example-travle']);
      await result.current.actions.addGroupGames('family', ['example-travle']);
    });
    expect(result.current.state.customGames.filter((g) => g.id === 'example-travle')).toHaveLength(1);
  });
});
