import { useState, type ReactNode } from 'react';
import { myGroups } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { GameDefinition } from '../games/types';
import { AddToGroupsSheet } from './AddToGroupsSheet';

interface AddToGroup {
  /** Where "Add to …" adds: your one group, "a group" to choose from, or null when you're in none. */
  addTo: string | null;
  /** Adds the game at once if you're in one group; otherwise opens the sheet to choose. */
  add: (game: GameDefinition) => Promise<void>;
  saving: boolean;
  error: string | null;
  /** The sheet, while it's open. Render it somewhere on the page. */
  sheet: ReactNode;
}

/** Adding a game to one or more of your groups. `onAdded` gets a line for the toast. */
export function useAddToGroup(onAdded: (message: string) => void, sheetNote?: string): AddToGroup {
  const { addGroupGames } = useStoreActions();
  const groups = myGroups(useAppState());
  const onlyGroup = groups.length === 1 ? groups[0] : undefined;
  const [choosingFor, setChoosingFor] = useState<GameDefinition | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(game: GameDefinition) {
    if (!onlyGroup) {
      setChoosingFor(game);
      return;
    }
    setError(null);
    setSaving(true);
    const saved = await addGroupGames(onlyGroup.id, [game.id]);
    setSaving(false);
    if (saved.ok) onAdded(`Added ${game.name} to ${onlyGroup.name}`);
    else setError(saved.error);
  }

  return {
    addTo: onlyGroup?.name ?? (groups.length > 0 ? 'a group' : null),
    add,
    saving,
    error,
    sheet: choosingFor && (
      <AddToGroupsSheet game={choosingFor} note={sheetNote} onClose={() => setChoosingFor(null)} onAdded={onAdded} />
    ),
  };
}
