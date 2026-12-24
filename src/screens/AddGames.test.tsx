import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import { StoreProvider, useAppState } from '../data/store';
import { NewGameFlow } from '../components/NewGameFlow';
import { AddGames } from './AddGames';

const QUORDLE_SAMPLE = 'Daily Quordle 1042\n6️⃣5️⃣\n🟩🟩🟩🟩\nTotal 27\nquordle.com';

/** Shows the family group's games below the screen, so tests can see what was saved. */
function FamilyGames() {
  const state = useAppState();
  const family = state.groups.find((g) => g.id === 'family')!;
  const names = family.gameIds.map((id) => state.customGames.find((c) => c.id === id)?.name ?? id);
  return <output aria-label="family games">{names.join(', ')}</output>;
}

function renderScreen(onDone = vi.fn()) {
  render(
    <StoreProvider initialState={sampleState()}>
      <AddGames groupId="family" onDone={onDone} onCancel={vi.fn()} />
      <FamilyGames />
    </StoreProvider>,
  );
  return onDone;
}

const familyGames = () => screen.getByLabelText('family games').textContent;

describe('AddGames', () => {
  it('locks the group’s games and adds picked library games', async () => {
    const onDone = renderScreen();
    expect(screen.getByRole('checkbox', { name: /Wordle/ })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: /Wordle/ })).toBeChecked();
    expect(screen.getByText('3 of 50 in the group')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /Krillion/ }));
    expect(screen.getByText('1 picked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 game' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(familyGames()).toBe('wordle, nyt-mini, contexto, krillion');
  });

  it('sets up a new game from a pasted result, then adds it with the rest', async () => {
    const onDone = renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: QUORDLE_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 2: each number is a choice with its words; the keycap emoji stay text. None is picked for you.
    const question = screen.getByRole('group', { name: 'Which number is your score?' });
    const choices = within(question).getAllByRole('radio');
    expect(choices.map((c) => c.closest('label')!.textContent)).toEqual([
      '1042 Daily Quordle 1042',
      '27 Total 27',
      'None of these',
    ]);
    for (const choice of choices) expect(choice).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Pick your score first');
    expect(choices[0]).toHaveFocus();
    fireEvent.click(choices[1]!);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(choices[1]!.closest('label')).toHaveTextContent('Your score');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 3: the name comes from the first line; which score wins isn't picked for you.
    expect(screen.getByLabelText(/Game name/)).toHaveValue('Daily Quordle');
    expect(screen.getByRole('button', { name: 'Add Daily Quordle' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Lower is better/ }));
    // A plain number after the name could be a score, so the app doesn't take it as the puzzle number.
    expect(screen.getByText('No number')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change the puzzle number' }));
    const sheet = screen.getByRole('dialog', { name: 'Which puzzle is this?' });
    expect(within(sheet).getAllByRole('radio')).toHaveLength(2); // not the score
    fireEvent.click(within(sheet).getByRole('radio', { name: /1042/ }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(screen.getByText('The next one should say 1043.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Daily Quordle' }));

    // Back on the list, ticked and marked New; nothing is saved until Add.
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(familyGames()).toBe('wordle, nyt-mini, contexto');
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 game' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(familyGames()).toBe('wordle, nyt-mini, contexto, Daily Quordle');
  });

  it('spots a game the library already has', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), {
      target: { value: 'Krillion #155 🦐\n295\n\n🦑🐟🏮⬛🐟🐟🦑' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('That’s Krillion')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Krillion to Family' }));
    expect(screen.getByRole('checkbox', { name: /Krillion/ })).toBeChecked();
  });

  it('says plainly when a result starts with a number', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: '27 guesses today!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('This game can’t be added');
  });

  it('shows pasted markup as text, never HTML', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    const hostile = 'Evil <img src=x onerror=alert(1)> 5';
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: hostile } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const page = screen.getByRole('main');
    expect(page.querySelector('img')).toBeNull();
    expect(page.querySelector('pre')!.textContent).toBe(hostile);
    expect(screen.getByRole('radio', { name: /^5 ….*alert\(1\)> 5$/ })).toBeInTheDocument();
  });

  it('won’t take a name the library already has', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: 'Wordlish 3 of 5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('radio', { name: /^3 / }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByLabelText(/Game name/), { target: { value: 'wordle' } });
    fireEvent.click(screen.getByRole('radio', { name: /Higher is better/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('already a game called that');
    expect(screen.getByRole('button', { name: 'Add wordle' })).toBeDisabled();
  });
});

describe('the rule that gets saved', () => {
  const CRATES = 'Crate Stack #12\n12/23/2026\nTotal: 95/500\nBonus 7';
  const click = (role: string, name: string | RegExp) => fireEvent.click(screen.getByRole(role, { name }));
  const pasteSample = (value: string) => {
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value } });
    click('button', 'Next');
  };
  const pickInSheet = (name: RegExp) =>
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name, hidden: true }));

  function renderFlow() {
    const onDone = vi.fn();
    render(
      <NewGameFlow
        findKnown={() => undefined}
        takenNames={[]}
        destination={{ kind: 'my-games' }}
        alreadyThere={[]}
        onCancel={vi.fn()}
        onPickExisting={vi.fn()}
        onDone={onDone}
      />,
    );
    pasteSample(CRATES);
    return onDone;
  }

  it('matches the screens, even for numbers kept under “more”', () => {
    const onDone = renderFlow();
    fireEvent.click(screen.getByRole('radio', { name: /^500 /, hidden: true }));
    click('button', 'Next');
    expect(screen.getByText('The next one should say 13.')).toBeInTheDocument();

    // Closing the sheet without Done changes nothing.
    click('button', 'Change the puzzle number');
    pickInSheet(/^23 /);
    click('button', 'Close');
    expect(screen.getByText('The next one should say 13.')).toBeInTheDocument();

    click('button', 'Change the puzzle number');
    pickInSheet(/^23 /);
    click('button', 'Done');
    expect(screen.getByText('The next one should say 24.')).toBeInTheDocument();

    click('radio', /Higher is better/);
    click('button', 'Add Crate Stack');
    // 12, 12, 23, 2026, 95, 500, 7
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ scoreIndex: 5, puzzleIndex: 2 }), CRATES);
  });

  it('keeps a chosen puzzle until that number becomes the score, and forgets it with a new paste', () => {
    const onDone = renderFlow();
    click('radio', /^95 /);
    click('button', 'Next');
    click('button', 'Change the puzzle number');
    pickInSheet(/^7 /);
    click('button', 'Done');

    click('button', 'Change the score');
    fireEvent.click(screen.getByRole('radio', { name: /^500 /, hidden: true }));
    click('button', 'Next');
    expect(screen.getByText('The next one should say 8.')).toBeInTheDocument();
    click('button', 'Change the score');
    click('radio', /^7 /);
    click('button', 'Next');
    expect(screen.getByText('The next one should say 13.')).toBeInTheDocument();

    click('button', 'Back');
    click('button', 'Back');
    pasteSample('Hue Hunt #88\n40');
    for (const choice of screen.getAllByRole('radio')) expect(choice).not.toBeChecked();
    click('radio', /^40 /);
    click('button', 'Next');
    click('radio', /Lower is better/);
    click('button', 'Add Hue Hunt');
    expect(onDone).toHaveBeenCalledWith(
      { name: 'Hue Hunt', direction: 'lower', matchText: 'Hue Hunt #', scoreIndex: 1, puzzleIndex: 0, url: null },
      'Hue Hunt #88\n40',
    );
  });
});
