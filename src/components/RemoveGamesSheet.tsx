import { useEffect, useRef, useState } from 'react';
import { useStoreActions } from '../data/store';
import type { Group } from '../data/types';
import type { GameDefinition } from '../games/types';
import { plural } from '../lib/plural';

interface Props {
  group: Group;
  /** The group's games. */
  games: GameDefinition[];
  onClose: () => void;
  onRemoved: (games: GameDefinition[]) => void;
}

/** Picks games to take off a group's list, then asks "Are you sure?", naming them. */
export function RemoveGamesSheet({ group, games, onClose, onRemoved }: Props) {
  const { removeGroupGames } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Games someone else removes meanwhile drop out.
  const picked = games.filter((g) => pickedIds.includes(g.id));
  const count = plural(picked.length, 'game');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  /** Moves between picking and "Are you sure?", and starts keyboards and screen readers at the new title. */
  function showStep(confirm: boolean) {
    setError(null);
    setConfirming(confirm);
    title.current?.focus();
  }

  function toggle(id: string) {
    setPickedIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  async function remove() {
    setError(null);
    setSaving(true);
    const saved = await removeGroupGames(
      group.id,
      picked.map((g) => g.id),
    );
    setSaving(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    onRemoved(picked);
    dialog.current?.close();
  }

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby="remove-games-title"
      onClose={onClose}
      // Escape or Back can't close it while removing: if that failed, nobody would be told.
      onCancel={(e) => saving && e.preventDefault()}
    >
      <h2 id="remove-games-title" ref={title} tabIndex={-1}>
        {confirming ? 'Are you sure?' : 'Remove games'}
      </h2>
      {confirming ? (
        <>
          <p className="who">{`You’ve picked ${count} to remove from ${group.name}:`}</p>
          <ul className="picked-games">
            {picked.map((game) => (
              <li key={game.id}>{game.name}</li>
            ))}
          </ul>
          <p className="hint">
            This changes the board and history for everyone in the group. Scores are kept, and come back if you add the
            game again.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="danger-btn" disabled={saving || picked.length === 0} onClick={remove}>
            {saving ? 'Removing…' : `Yes, remove ${count}`}
          </button>
          <button type="button" className="secondary wide" disabled={saving} onClick={() => showStep(false)}>
            Go back
          </button>
        </>
      ) : (
        <>
          <p className="who">Pick the games to take off {group.name}’s board.</p>
          <ul className="pick-list in-sheet">
            {games.map((game) => (
              <li key={game.id}>
                <label className="pick">
                  <input type="checkbox" checked={pickedIds.includes(game.id)} onChange={() => toggle(game.id)} />
                  <span className="name">{game.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="danger-btn" disabled={picked.length === 0} onClick={() => showStep(true)}>
            {picked.length === 0 ? 'Remove' : `Remove ${count}`}
          </button>
          <button type="button" className="secondary wide" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </>
      )}
    </dialog>
  );
}
