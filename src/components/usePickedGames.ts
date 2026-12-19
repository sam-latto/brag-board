import { useState } from 'react';
import { knownGameFor } from '../data/selectors';
import type { AppState } from '../data/types';
import type { NewCustomGame } from '../games/customGame';
import type { GameDefinition } from '../games/types';

/**
 * What's ticked in the game list, when creating a group or adding games to one:
 * library games by id, and new games set up with paste-and-tap but not saved yet.
 * Spread `pickerProps` on GamePicker and, while `settingUp`, `newGameProps` on NewGameFlow.
 */
export function usePickedGames(state: AppState, library: GameDefinition[]) {
  const [picked, setPicked] = useState<string[]>([]);
  const [newGames, setNewGames] = useState<NewCustomGame[]>([]);
  const [settingUp, setSettingUp] = useState(false);

  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return {
    picked,
    setPicked,
    newGames,
    setNewGames,
    count: picked.length + newGames.length,
    settingUp,
    pickerProps: {
      picked,
      onToggle: toggle,
      newGames,
      onRemoveNew: (index: number) => setNewGames((rules) => rules.filter((_, i) => i !== index)),
      onAddNew: () => setSettingUp(true),
    },
    newGameProps: {
      findKnown: (sample: string, matchText: string | null) => knownGameFor(state, sample, matchText),
      takenNames: [...library.map((g) => g.name), ...newGames.map((g) => g.name)],
      onCancel: () => setSettingUp(false),
      onPickExisting: (id: string) => {
        setPicked((ids) => (ids.includes(id) ? ids : [...ids, id]));
        setSettingUp(false);
      },
      onDone: (rule: NewCustomGame) => {
        setNewGames((rules) => [...rules, rule]);
        setSettingUp(false);
      },
    },
  };
}
