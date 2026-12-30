import { useCallback, useMemo, useRef, useState } from 'react';
import { groupGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { Group } from '../data/types';
import type { GameDefinition } from '../games/types';
import { plural } from '../lib/plural';
import { RemoveGamesSheet } from './RemoveGamesSheet';
import { Toast, type ToastMessage } from './Toast';

interface Props {
  group: Group;
  /** Opens adding games to this group. Not shown when missing. */
  onAddGames?: () => void;
}

/** Group settings' games: how many there are, and adding or removing them, which anyone in the group can do. */
export function GroupGames({ group, onAddGames }: Props) {
  const state = useAppState();
  const { addGroupGames } = useStoreActions();
  const games = groupGames(state, group);
  const [removing, setRemoving] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<GameDefinition[] | null>(null);
  const clearToast = useCallback(() => setRemoved(null), []);
  const title = useRef<HTMLHeadingElement>(null);

  // Built from the current addGroupGames, not kept from when the games were removed:
  // that one still sees them in the group, so it would add nothing.
  const toast = useMemo<ToastMessage | null>(() => {
    if (!removed) return null;
    const [first] = removed;
    const what = removed.length === 1 && first ? first.name : plural(removed.length, 'game');
    const putBack = async () => {
      const saved = await addGroupGames(
        group.id,
        removed.map((g) => g.id),
      );
      if (!saved.ok) setUndoError(saved.error);
    };
    return { message: `Removed ${what} from ${group.name}`, undo: () => void putBack() };
  }, [removed, addGroupGames, group.id, group.name]);

  function closeSheet() {
    setRemoving(false);
    // With no games left, the button that opened the sheet is gone.
    if (games.length === 0) title.current?.focus();
  }

  return (
    <>
      <h2 className="section-label" ref={title} tabIndex={-1}>
        Games <small>{games.length}</small>
      </h2>
      <div className="games-actions">
        {onAddGames && (
          <button type="button" className="textbtn" onClick={onAddGames}>
            + Add a game
          </button>
        )}
        {games.length > 0 && (
          <button
            type="button"
            className="textbtn"
            onClick={() => {
              setUndoError(null);
              setRemoved(null);
              setRemoving(true);
            }}
          >
            Remove games
          </button>
        )}
      </div>
      {undoError && (
        <p className="error" role="alert">
          {undoError}
        </p>
      )}
      {removing && <RemoveGamesSheet group={group} games={games} onClose={closeSheet} onRemoved={setRemoved} />}
      <Toast toast={toast} onDone={clearToast} />
    </>
  );
}
