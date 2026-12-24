import { useState } from 'react';
import { NewGameFlow } from '../components/NewGameFlow';
import { MY_GAME_NAME_TAKEN, NAME_TAKEN } from '../data/groupGames';
import { allGames, knownGameFor, myGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';

interface Props {
  onCancel: () => void;
  /** After the game is on My games, with the result that was pasted to add it. */
  onAdded: (gameId: string, sample: string) => void;
}

/** Adds a game to My games by paste and tap, with no group (docs/design/my-games.md, frame 7). */
export function AddMyGame({ onCancel, onAdded }: Props) {
  const state = useAppState();
  const { addMyCustomGame, addToMyGames } = useStoreActions();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save<T extends { ok: true } | { ok: false; error: string }>(saveIt: () => Promise<T>) {
    setSaving(true);
    setError(null);
    const saved = await saveIt();
    // Once saved, this screen closes; staying busy until then keeps the new game from looking like a taken name.
    if (!saved.ok) {
      setSaving(false);
      setError(saved.error === NAME_TAKEN ? MY_GAME_NAME_TAKEN : saved.error);
    }
    return saved;
  }

  return (
    <NewGameFlow
      findKnown={(sample, matchText) => knownGameFor(state, sample, matchText)}
      takenNames={allGames(state).map((g) => g.name)}
      destination={{ kind: 'my-games' }}
      alreadyThere={myGames(state).map((g) => g.id)}
      saving={saving}
      saveError={error}
      onCancel={onCancel}
      onPickExisting={async (gameId, sample) => {
        const saved = await save(() => addToMyGames(gameId));
        if (saved.ok) onAdded(gameId, sample);
      }}
      onDone={async (rule, sample) => {
        const saved = await save(() => addMyCustomGame(rule));
        if (saved.ok) onAdded(saved.gameId, sample);
      }}
    />
  );
}
