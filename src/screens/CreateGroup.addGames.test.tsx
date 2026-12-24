// Creating a group with new paste-and-tap games: the games are saved to the
// library first (with no group), then the group is made with them. Checks the
// happy path and a failure at each step part way through.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewCustomGame } from '../games/customGame';
import { sampleState } from '../data/sampleData';
import type { StoreActions } from '../data/store';
import { StoreProvider, useAppState } from '../data/store';
import { CreateGroup } from './CreateGroup';

// Lets a test make the store fail on a chosen call, on top of the real sample store.
const failures = vi.hoisted(() => ({
  customAt: null as number | null,
  customCalls: 0,
  createOnce: false,
  seen: [] as { kind: string; args: unknown[] }[],
}));

vi.mock('../data/store', async (importOriginal) => {
  const real = await importOriginal<typeof import('../data/store')>();
  return {
    ...real,
    useStoreActions(): StoreActions {
      const actions = real.useStoreActions();
      return {
        ...actions,
        async addCustomGame(rule: NewCustomGame, groupId: string | null) {
          failures.seen.push({ kind: 'addCustomGame', args: [rule.name, groupId] });
          const call = failures.customCalls++;
          if (failures.customAt === call) return { ok: false, error: 'You can add up to 10 new games a day.' };
          return actions.addCustomGame(rule, groupId);
        },
        async createGroup(name: string, gameIds: string[]) {
          failures.seen.push({ kind: 'createGroup', args: [name, gameIds] });
          if (failures.createOnce) {
            failures.createOnce = false;
            return { ok: false, error: 'Couldn’t save. Try again.' };
          }
          return actions.createGroup(name, gameIds);
        },
      };
    },
  };
});

beforeEach(() => {
  failures.customAt = null;
  failures.customCalls = 0;
  failures.createOnce = false;
  failures.seen = [];
});

/** Shows every group's name and games (custom games by name) so tests can see what was saved. */
function Saved() {
  const state = useAppState();
  const nameOf = (id: string) => state.customGames.find((c) => c.id === id)?.name ?? id;
  return (
    <>
      <output aria-label="library">{state.customGames.map((c) => c.name).join(', ')}</output>
      <output aria-label="groups">
        {state.groups.map((g) => `${g.name}: ${g.gameIds.map(nameOf).join(', ')}`).join(' | ')}
      </output>
    </>
  );
}

function renderScreen() {
  const onCreated = vi.fn();
  render(
    <StoreProvider initialState={sampleState()}>
      <CreateGroup onCreated={onCreated} onCancel={vi.fn()} />
      <Saved />
    </StoreProvider>,
  );
  return onCreated;
}

const library = () => screen.getByLabelText('library').textContent;
const groupLine = (name: string) =>
  screen
    .getByLabelText('groups')
    .textContent!.split(' | ')
    .find((g) => g.startsWith(`${name}:`));

function nameGroup(name: string) {
  fireEvent.change(screen.getByLabelText(/Group name/), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Next: pick games' }));
}

/** Sets up a new game from a sample whose last number is the score. */
function setUpGame(sample: string, name: string) {
  fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
  fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: sample } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  const question = screen.getByRole('group', { name: 'Which number is your score?' });
  const isScore = (radio: HTMLElement) => /^\d/.test(radio.closest('label')!.textContent) && !radio.closest('details');
  fireEvent.click(within(question).getAllByRole('radio').filter(isScore).at(-1)!);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(screen.getByLabelText(/Game name/), { target: { value: name } });
  fireEvent.click(screen.getByRole('radio', { name: /Higher is better/ }));
  fireEvent.click(screen.getByRole('button', { name: `Add ${name}` }));
}

const QUORDLE = 'Daily Quordle 1042\n🟩🟩\nTotal 27';
const BANDLE = 'Bandle #812 4/6\nScore 88';

describe('CreateGroup with new games', () => {
  it('saves new games to the library with no group, then creates the group with them', async () => {
    const onCreated = renderScreen();
    nameGroup('Climbers');
    fireEvent.click(screen.getByRole('checkbox', { name: /Krillion/ }));
    setUpGame(QUORDLE, 'Quordle');
    setUpGame(BANDLE, 'Bandle');
    expect(library()).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Create group with 3 games' }));
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalled());

    expect(failures.seen.map((s) => s.kind)).toEqual(['addCustomGame', 'addCustomGame', 'createGroup']);
    expect(failures.seen.slice(0, 2).map((s) => s.args[1])).toEqual([null, null]);
    expect(library()).toBe('Quordle, Bandle');
    expect(groupLine('Climbers')).toBe('Climbers: krillion, Quordle, Bandle');
  });

  it('a new game that fails stops before the group is made, and a retry doesn’t add the saved one twice', async () => {
    const onCreated = renderScreen();
    nameGroup('Climbers');
    setUpGame(QUORDLE, 'Quordle');
    setUpGame(BANDLE, 'Bandle');
    failures.customAt = 1; // Bandle fails
    fireEvent.click(screen.getByRole('button', { name: 'Create group with 2 games' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bandle: You can add up to 10 new games a day.');
    expect(failures.seen.map((s) => s.kind)).toEqual(['addCustomGame', 'addCustomGame']);
    expect(onCreated).not.toHaveBeenCalled();
    expect(groupLine('Climbers')).toBeUndefined();
    // Quordle is saved and now an ordinary pick; Bandle is still waiting, marked New.
    expect(library()).toBe('Quordle');
    expect(screen.getByRole('checkbox', { name: /Quordle/ })).toBeChecked();
    expect(screen.getAllByText('New')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Create group with 2 games' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Create group with 2 games' }));
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(failures.seen.filter((s) => s.kind === 'addCustomGame').map((s) => s.args[0])).toEqual([
      'Quordle',
      'Bandle',
      'Bandle',
    ]);
    expect(library()).toBe('Quordle, Bandle');
    expect(groupLine('Climbers')).toBe('Climbers: Quordle, Bandle');
  });

  it('if the group itself fails, the saved games become picks and a retry doesn’t save them again', async () => {
    const onCreated = renderScreen();
    nameGroup('Climbers');
    setUpGame(QUORDLE, 'Quordle');
    failures.createOnce = true;
    fireEvent.click(screen.getByRole('button', { name: 'Create group with 1 game' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t save');
    expect(screen.queryByText('New')).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Quordle/ })).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'Create group with 1 game' }));
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(failures.seen.filter((s) => s.kind === 'addCustomGame')).toHaveLength(1);
    expect(library()).toBe('Quordle');
    expect(groupLine('Climbers')).toBe('Climbers: Quordle');
  });

  it('shows hostile game names and samples as text', async () => {
    renderScreen();
    nameGroup('<b>Climbers</b>');
    setUpGame('Evil <img src=x onerror=alert(1)> #3 9', '<img src=x onerror=alert(1)>');
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(screen.getByText('<b>Climbers</b>')).toBeInTheDocument();
  });
});
