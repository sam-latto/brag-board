import { useState } from 'react';
import { GamePicker } from '../components/GamePicker';
import { BackButton } from '../components/BackButton';
import { NewGameFlow } from '../components/NewGameFlow';
import { useScreensUnder } from '../components/usePhoneBack';
import { usePickedGames } from '../components/usePickedGames';
import type { NewCustomGame } from '../games/customGame';
import { allGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { MAX_GROUP_GAMES } from '../data/validation';

interface Props {
  groupId: string;
  onDone: () => void;
  onCancel: () => void;
}

/**
 * Adds games to a group that already exists: from the shared library, or new
 * ones set up by paste-and-tap. Anyone in the group can. See docs/design/add-game.md.
 */
export function AddGames({ groupId, onDone, onCancel }: Props) {
  const state = useAppState();
  const { addGroupGames, addCustomGame } = useStoreActions();
  const library = allGames(state);
  const games = usePickedGames(state, library);
  useScreensUnder(games.settingUp ? 1 : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const group = state.groups.find((g) => g.id === groupId);

  async function save() {
    setBusy(true);
    setError(null);
    if (games.picked.length) {
      const added = await addGroupGames(groupId, games.picked);
      if (!added.ok) {
        setBusy(false);
        setError(added.error);
        return;
      }
      games.setPicked([]);
    }
    // One at a time, so a game that fails stays ticked here to try again.
    const failed: NewCustomGame[] = [];
    let firstError: string | null = null;
    for (const rule of games.newGames) {
      const saved = await addCustomGame(rule, groupId);
      if (!saved.ok) {
        failed.push(rule);
        firstError ??= `${rule.name}: ${saved.error}`;
      }
    }
    setBusy(false);
    if (firstError) {
      games.setNewGames(failed);
      setError(firstError);
    } else {
      onDone();
    }
  }

  if (!group) return null;
  const full = group.gameIds.length + games.count >= MAX_GROUP_GAMES;

  if (games.settingUp) {
    return (
      <NewGameFlow
        {...games.newGameProps}
        destination={{ kind: 'group', name: group.name }}
        alreadyThere={group.gameIds}
      />
    );
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <BackButton onClick={onCancel}>{group.name}</BackButton>
      </div>
      <h1 className="screen-title">Add games</h1>
      <p className="lede">
        Pick more games for <b>{group.name}</b>. Everyone in the group will see them.
      </p>
      <div className="screen-body">
        <p className="count-line" aria-live="polite">
          <b>{games.count} picked</b>
          <span>
            {group.gameIds.length} of {MAX_GROUP_GAMES} in the group
          </span>
        </p>
        {full && (
          <p className="notice-line">
            <b>That’s the most a group can have.</b> A group can have up to {MAX_GROUP_GAMES} games.
          </p>
        )}
        <GamePicker {...games.pickerProps} library={library} inGroup={group.gameIds} full={full} pickedTag="Adding" />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="primary" disabled={busy || games.count === 0} onClick={save}>
          {busy ? 'Adding…' : games.count ? `Add ${games.count} game${games.count === 1 ? '' : 's'}` : 'Add games'}
        </button>
      </div>
    </main>
  );
}
