import { useEffect, useRef, useState } from 'react';
import type { GameDefinition } from '../games/types';
import { groupGames, myGroups } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { MAX_GROUP_GAMES } from '../data/validation';
import { plural } from '../lib/plural';
import { CloseIcon } from './Icons';

interface Props {
  game: GameDefinition;
  /** A line under the title. */
  note?: string;
  onClose: () => void;
  /** After adding, with a line for the toast, e.g. "Added Strands to 2 groups". */
  onAdded: (message: string) => void;
}

/** Tick one or more of your groups to add a game to (docs/design/profile-v2.md, frame 3). */
export function AddToGroupsSheet({ game, note, onClose, onAdded }: Props) {
  const state = useAppState();
  const { addGroupGames } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const [ticked, setTicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const groups = myGroups(state);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const toggle = (groupId: string) =>
    setTicked((t) => (t.includes(groupId) ? t.filter((id) => id !== groupId) : [...t, groupId]));

  const addLabel = (ids: string[]) =>
    ids.length === 1 ? (groups.find((g) => g.id === ids[0])?.name ?? '1 group') : `${ids.length} groups`;

  async function add() {
    setSaving(true);
    setError(null);
    const added: string[] = [];
    for (const groupId of ticked) {
      const saved = await addGroupGames(groupId, [game.id]);
      if (!saved.ok) {
        setError(saved.error);
        break;
      }
      added.push(groupId);
    }
    setSaving(false);
    setTicked((t) => t.filter((id) => !added.includes(id)));
    if (added.length === ticked.length) {
      onAdded(`Added ${game.name} to ${addLabel(added)}`);
      dialog.current?.close();
    }
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="add-to-title" onClose={onClose}>
      <div className="sheet-head">
        <h2 id="add-to-title">Add {game.name} to</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
          <CloseIcon />
        </button>
      </div>
      {note && <p className="sheet-lede">{note}</p>}
      <ul className="pick-list add-to-list">
        {groups.map((group) => {
          const plays = group.gameIds.includes(game.id);
          const full = !plays && group.gameIds.length >= MAX_GROUP_GAMES;
          return (
            <li key={group.id}>
              <label className={plays ? 'pick in' : 'pick'}>
                <input
                  type="checkbox"
                  checked={plays || ticked.includes(group.id)}
                  disabled={plays || full || saving}
                  onChange={() => toggle(group.id)}
                />
                <span className="name">
                  {group.name}
                  <small>
                    {plural(group.memberIds.length, 'person', 'people')},{' '}
                    {plural(groupGames(state, group).length, 'game')}
                  </small>
                </span>
                {plays && <span className="tag">Plays it</span>}
                {full && <span className="tag">Full: {MAX_GROUP_GAMES} games</span>}
              </label>
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="primary" disabled={ticked.length === 0 || saving} onClick={add}>
        {saving ? 'Adding…' : ticked.length === 0 ? 'Add' : `Add to ${addLabel(ticked)}`}
      </button>
    </dialog>
  );
}
