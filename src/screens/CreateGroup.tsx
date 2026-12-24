import { useState } from 'react';
import { GamePicker } from '../components/GamePicker';
import { Chevron } from '../components/Icons';
import { NewGameFlow } from '../components/NewGameFlow';
import { usePickedGames } from '../components/usePickedGames';
import { allGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { MAX_GROUP_GAMES, MAX_GROUP_NAME } from '../data/validation';

const NAME_IDEAS = ['Family', 'Work friends', 'Book Club', 'Roommates'];

interface Props {
  onCreated: (groupId: string) => void;
  onCancel: () => void;
}

/** Two steps: name the group, then pick its games from the shared library. */
export function CreateGroup({ onCreated, onCancel }: Props) {
  const state = useAppState();
  const { createGroup, addCustomGame } = useStoreActions();
  const [step, setStep] = useState<'name' | 'games'>('name');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const library = allGames(state);
  const games = usePickedGames(state, library);

  async function create() {
    setBusy(true);
    setError(null);
    // New games go into the library first, since the group doesn't exist yet. One that
    // fails stops here and stays ticked; ones that saved become ordinary picks.
    const ids = [...games.picked];
    for (const [i, rule] of games.newGames.entries()) {
      const saved = await addCustomGame(rule, null);
      if (!saved.ok) {
        games.setPicked(ids);
        games.setNewGames(games.newGames.slice(i));
        setBusy(false);
        setError(`${rule.name}: ${saved.error}`);
        return;
      }
      ids.push(saved.gameId);
    }
    games.setPicked(ids);
    games.setNewGames([]);
    const created = await createGroup(name, ids);
    setBusy(false);
    if (created.ok) onCreated(created.groupId);
    else setError(created.error);
  }

  if (games.settingUp) {
    return (
      <NewGameFlow
        {...games.newGameProps}
        destination={{ kind: 'group', name: name.trim() || null }}
        alreadyThere={games.picked}
      />
    );
  }

  if (step === 'name') {
    return (
      <main className="app screen">
        <div className="screen-top">
          <button type="button" className="back" onClick={onCancel}>
            <Chevron dir="left" />
            Cancel
          </button>
          <span className="step-label">Step 1 of 2</span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setStep('games');
          }}
        >
          <h1 className="screen-title">Name your group</h1>
          <p className="lede">Everyone in the group sees this name. You can change it later.</p>
          <div className="screen-body">
            <label className="field-label" htmlFor="group-name">
              Group name
              <span>
                {name.trim().length} / {MAX_GROUP_NAME}
              </span>
            </label>
            <input
              id="group-name"
              className="input"
              maxLength={MAX_GROUP_NAME}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className="chips chips-wrap" aria-label="Name ideas">
              {NAME_IDEAS.map((idea) => (
                <button key={idea} type="button" onClick={() => setName(idea)}>
                  {idea}
                </button>
              ))}
            </div>
            <button type="submit" className="primary" disabled={!name.trim()}>
              Next: pick games
            </button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={() => setStep('name')}>
          <Chevron dir="left" />
          Back
        </button>
        <span className="step-label">Step 2 of 2</span>
      </div>
      <h1 className="screen-title">Pick your games</h1>
      <p className="lede">
        Choose the games <b>{name.trim()}</b> plays. You can add more later.
      </p>
      <div className="screen-body">
        <GamePicker {...games.pickerProps} library={library} full={games.count >= MAX_GROUP_GAMES} />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="primary" disabled={busy} onClick={create}>
          {busy
            ? 'Creating…'
            : games.count
              ? `Create group with ${games.count} game${games.count === 1 ? '' : 's'}`
              : 'Create group'}
        </button>
      </div>
    </main>
  );
}
