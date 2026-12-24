import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sampleState } from '../data/sampleData';
import { StoreProvider, useAppState } from '../data/store';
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

  it('sets up a new game by paste and tap, then adds it with the rest', async () => {
    const onDone = renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: QUORDLE_SAMPLE } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 2: the numbers are buttons; the keycap emoji stay text.
    const sample = screen.getByRole('group', { name: /Your pasted result/ });
    expect(
      within(sample)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['1042', '27']);
    expect(sample.textContent).toBe(QUORDLE_SAMPLE);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Tap the number that’s your score');
    fireEvent.click(within(sample).getByRole('button', { name: '27, number 2 of 2' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Tap the puzzle number too');
    fireEvent.click(within(sample).getByRole('button', { name: '1042, number 1 of 2' }));
    expect(within(sample).getByRole('button', { name: '27, the score' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sample).getByRole('button', { name: '1042, the puzzle number' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    // Step 3: the name comes from the first line; which score wins isn't picked for you.
    expect(screen.getByLabelText(/Game name/)).toHaveValue('Daily Quordle');
    expect(screen.getByRole('button', { name: 'Add Daily Quordle' })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /Lower is better/ }));
    expect(screen.getByText(/score 27, lower wins/)).toBeInTheDocument();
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
    const sample = screen.getByRole('group', { name: /Your pasted result/ });
    expect(sample.querySelector('img')).toBeNull();
    expect(sample.textContent).toBe(hostile);
  });

  it('won’t take a name the library already has', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: '+ Add a game that isn’t listed' }));
    fireEvent.change(screen.getByLabelText('A shared result'), { target: { value: 'Wordlish 3 of 5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: '3, number 1 of 2' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /use the date/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByLabelText(/Game name/), { target: { value: 'wordle' } });
    fireEvent.click(screen.getByRole('radio', { name: /Higher is better/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('already a game called that');
    expect(screen.getByRole('button', { name: 'Add wordle' })).toBeDisabled();
  });
});
