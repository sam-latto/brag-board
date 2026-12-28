// Group settings on its own: the lede, the just-created screen, leaving (and
// its error path), and hostile group and game names. Sample mode: Maya started
// Lunch Crew; Rosa started Family; Maya isn't in Book Club.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import { StoreProvider, useAppState, type SaveResult } from '../data/store';
import type { AppState } from '../data/types';
import { localDay } from '../lib/dates';
import { inviteLink, inviteMessage } from '../lib/inviteCode';
import { GroupGrid } from './GroupGrid';
import { GroupSettings } from './GroupSettings';

vi.mock('../data/supabaseClient', () => ({ supabase: null }));

// Lets a test swap in its own leaveGroup; otherwise the sample store's is used.
const override = vi.hoisted(() => ({ leaveGroup: null as null | ((groupId: string) => Promise<SaveResult>) }));
vi.mock('../data/store', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../data/store')>();
  return {
    ...mod,
    useStoreActions: () => {
      const actions = mod.useStoreActions();
      return override.leaveGroup ? { ...actions, leaveGroup: override.leaveGroup } : actions;
    },
  };
});

const TODAY = localDay();
const EVIL = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

function expectNoInjectedElements(container: HTMLElement) {
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('img[src="x"]')).toBeNull();
  expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
}

function Page(props: { groupId: string; justCreated?: boolean; onLeft?: () => void; onDone?: () => void }) {
  const group = useAppState().groups.find((g) => g.id === props.groupId);
  return group ? (
    <GroupSettings
      group={group}
      justCreated={props.justCreated}
      onDone={props.onDone ?? (() => {})}
      onAddGames={() => {}}
      onLeft={props.onLeft ?? (() => {})}
    />
  ) : (
    <p>Gone</p>
  );
}

async function renderPage(props: Parameters<typeof Page>[0], state: AppState = sampleState(TODAY)) {
  const view = render(
    <StoreProvider initialState={state}>
      <Page {...props} />
    </StoreProvider>,
  );
  await act(async () => {}); // let the Removed list load
  return view;
}

afterEach(() => {
  override.leaveGroup = null;
});

describe('the lede', () => {
  it('says "You started it." to the starter', async () => {
    await renderPage({ groupId: 'lunch-crew' });
    expect(screen.getByText('Lunch Crew. You started it.')).toBeInTheDocument();
  });

  it('names the starter to everyone else', async () => {
    await renderPage({ groupId: 'family' });
    expect(screen.getByText('Family. Started by Rosa.')).toBeInTheDocument();
    expect(screen.queryByText(/You started it/)).not.toBeInTheDocument();
  });

  it('shows only the name when the starter is unknown', async () => {
    const s = sampleState(TODAY);
    await renderPage(
      { groupId: 'family' },
      { ...s, groups: s.groups.map((g) => (g.id === 'family' ? { ...g, createdBy: 'nobody' } : g)) },
    );
    expect(document.querySelector('.lede')?.textContent).toBe('Family.');
  });
});

describe('just created', () => {
  it('shows the invite only: no People, Games or Leave', async () => {
    await renderPage({ groupId: 'lunch-crew', justCreated: true });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lunch Crew is ready!');
    expect(screen.getByText('7KQ2-M9XD-4HPT')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^People/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^Games/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Leave/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Add a game' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
  });

  it('both Skip and Go to finish', async () => {
    const onDone = vi.fn();
    await renderPage({ groupId: 'lunch-crew', justCreated: true, onDone });
    await click(screen.getByRole('button', { name: 'Skip for now' }));
    await click(screen.getByRole('button', { name: 'Go to Lunch Crew' }));
    expect(onDone).toHaveBeenCalledTimes(2);
  });
});

describe('sharing the invite', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
  });

  it('sends the welcome message with the link', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await renderPage({ groupId: 'lunch-crew' });
    await click(screen.getByRole('button', { name: 'Share invite link' }));
    expect(share).toHaveBeenCalledExactlyOnceWith({
      title: 'Join Lunch Crew on Brag Board',
      text: inviteMessage('Lunch Crew'),
      url: inviteLink('7KQ2-M9XD-4HPT'),
    });
  });
});

describe('the full page', () => {
  it('shows People, Games with a count, + Add a game and Leave', async () => {
    await renderPage({ groupId: 'family' });
    expect(screen.getByRole('heading', { name: /^People/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Games/ })).toHaveTextContent('Games 3');
    expect(screen.getByText('Wordle, NYT Mini, Contexto')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Add a game' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave Family' })).toBeInTheDocument();
  });
});

describe('leaving', () => {
  it('calls onLeft after a successful leave', async () => {
    const onLeft = vi.fn();
    await renderPage({ groupId: 'family', onLeft });
    await click(screen.getByRole('button', { name: 'Leave Family' }));
    await click(screen.getByRole('button', { name: 'Yes, leave' }));
    expect(onLeft).toHaveBeenCalledTimes(1);
  });

  it('shows the error as an alert and stays on the page when leaving fails', async () => {
    override.leaveGroup = vi.fn().mockResolvedValue({ ok: false, error: 'Couldn’t leave. Try again.' });
    const onLeft = vi.fn();
    await renderPage({ groupId: 'family', onLeft });
    await click(screen.getByRole('button', { name: 'Leave Family' }));
    await click(screen.getByRole('button', { name: 'Yes, leave' }));
    expect(override.leaveGroup).toHaveBeenCalledWith('family');
    expect(onLeft).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t leave. Try again.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Group settings');
    // Back to the first step, so they can try again.
    expect(screen.getByRole('button', { name: 'Leave Family' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Yes, leave' })).not.toBeInTheDocument();
  });

  it('disables Yes, leave and Keep while leaving', async () => {
    let finish: (r: SaveResult) => void = () => {};
    override.leaveGroup = vi.fn(() => new Promise<SaveResult>((resolve) => (finish = resolve)));
    const onLeft = vi.fn();
    await renderPage({ groupId: 'family', onLeft });
    await click(screen.getByRole('button', { name: 'Leave Family' }));
    await click(screen.getByRole('button', { name: 'Yes, leave' }));
    expect(screen.getByRole('button', { name: 'Yes, leave' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Keep' })).toBeDisabled();
    await act(async () => finish({ ok: true }));
    expect(onLeft).toHaveBeenCalledTimes(1);
  });
});

describe('hostile names', () => {
  function hostileState(): AppState {
    const s = sampleState(TODAY);
    return {
      ...s,
      customGames: [
        { id: 'evil-game', name: EVIL, direction: 'higher', matchText: 'Evil #', scoreIndex: 0, puzzleIndex: null },
      ],
      members: s.members.map((m) => (m.id === 'rosa' ? { ...m, name: EVIL } : m)),
      groups: s.groups.map((g) => (g.id === 'family' ? { ...g, name: EVIL, gameIds: [...g.gameIds, 'evil-game'] } : g)),
    };
  }

  it('render as text on the settings page', async () => {
    const { container } = await renderPage({ groupId: 'family' }, hostileState());
    expect(document.querySelector('.lede')?.textContent).toBe(`${EVIL}. Started by ${EVIL}.`);
    expect(document.querySelector('.group-games')?.textContent).toContain(EVIL);
    expect(screen.getByRole('button', { name: `Leave ${EVIL}` })).toBeInTheDocument();
    await click(screen.getByRole('button', { name: `Leave ${EVIL}` }));
    expectNoInjectedElements(container);
  });

  it('render as text on the just-created screen', async () => {
    const { container } = await renderPage({ groupId: 'family', justCreated: true }, hostileState());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${EVIL} is ready!`);
    expect(screen.getByRole('button', { name: `Go to ${EVIL}` })).toBeInTheDocument();
    expectNoInjectedElements(container);
  });

  it('render as text in the grid header, switcher and Group settings button', async () => {
    const s = hostileState();
    const family = s.groups.find((g) => g.id === 'family')!;
    const onOpen = vi.fn();
    const { container } = render(
      <StoreProvider initialState={s}>
        <GroupGrid
          group={family}
          day={TODAY}
          today={TODAY}
          onDayChange={() => {}}
          onGroupChange={() => {}}
          onOpenMyGames={() => {}}
          onOpenGame={() => {}}
          onOpenProfile={() => {}}
          onOpenGroupSettings={onOpen}
          onOpenHistory={() => {}}
          onCreateOrJoin={() => {}}
          onPost={() => {}}
        />
      </StoreProvider>,
    );
    expect(screen.getByLabelText(`Switch group. Showing ${EVIL}`)).toBeInTheDocument();
    await click(screen.getByRole('button', { name: 'Group settings' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expectNoInjectedElements(container);
  });
});

describe('no other group’s data', () => {
  it('the switcher lists only my groups, not Book Club', async () => {
    const s = sampleState(TODAY);
    render(
      <StoreProvider initialState={s}>
        <GroupGrid
          group={s.groups[0]!}
          day={TODAY}
          today={TODAY}
          onDayChange={() => {}}
          onGroupChange={() => {}}
          onOpenMyGames={() => {}}
          onOpenGame={() => {}}
          onOpenProfile={() => {}}
          onOpenGroupSettings={() => {}}
          onOpenHistory={() => {}}
          onCreateOrJoin={() => {}}
          onPost={() => {}}
        />
      </StoreProvider>,
    );
    const menu = screen.getByLabelText('Switch group. Showing Lunch Crew').closest('details')!;
    expect(menu.textContent).toContain('Family');
    expect(menu.textContent).not.toContain('Book Club');
    expect(document.body.textContent).not.toContain('B00K-C1VB-2026');
    expect(document.body.textContent).not.toContain('F4MV-2RTB-9KXQ');
  });

  it('the settings page shows only this group’s code and people', async () => {
    await renderPage({ groupId: 'family' });
    const text = document.body.textContent ?? '';
    expect(text).toContain('F4MV-2RTB-9KXQ');
    expect(text).not.toContain('7KQ2-M9XD-4HPT');
    expect(text).not.toContain('B00K-C1VB-2026');
    expect(text).not.toContain('Jonas'); // in Lunch Crew and Book Club, not Family
  });
});
