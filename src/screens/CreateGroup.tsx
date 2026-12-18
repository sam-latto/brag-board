import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { BUILTIN_GAMES } from '../games/builtins';
import { allGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { MAX_GROUP_NAME } from '../data/validation';

const NAME_IDEAS = ['Family', 'Work friends', 'Book Club', 'Roommates'];
const builtinIds = new Set(BUILTIN_GAMES.map((g) => g.id));

interface Props {
  onCreated: (groupId: string) => void;
  onCancel: () => void;
}

/** Two steps: name the group, then pick its games from the shared library. */
export function CreateGroup({ onCreated, onCancel }: Props) {
  const state = useAppState();
  const { createGroup } = useStoreActions();
  const [step, setStep] = useState<'name' | 'games'>('name');
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAddHint, setShowAddHint] = useState(false);

  const query = search.trim().toLowerCase();
  const matches = allGames(state).filter((g) => g.name.toLowerCase().includes(query));
  const sections = [
    { label: 'Built-in', games: matches.filter((g) => builtinIds.has(g.id)) },
    { label: 'Added by other groups', games: matches.filter((g) => !builtinIds.has(g.id)) },
  ].filter((s) => s.games.length > 0);

  function toggle(id: string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function create() {
    setBusy(true);
    setError(null);
    const created = await createGroup(name, picked);
    setBusy(false);
    if (created.ok) onCreated(created.groupId);
    else setError(created.error);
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
        <label className="field-label" htmlFor="game-search">
          Search games
        </label>
        <input
          id="game-search"
          className="input"
          type="search"
          placeholder="Game name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {sections.map((section) => (
          <section key={section.label}>
            <h2 className="section-label">{section.label}</h2>
            <ul className="pick-list">
              {section.games.map((game) => {
                const on = picked.includes(game.id);
                return (
                  <li key={game.id}>
                    <label className="pick">
                      <input type="checkbox" checked={on} onChange={() => toggle(game.id)} />
                      <span className="name">
                        {game.name}
                        <small>{game.ruleLabel}</small>
                      </span>
                      {on && <span className="added">Added</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {sections.length === 0 && <p className="hint">No saved game matches “{search.trim()}”.</p>}

        <button type="button" className="textbtn" onClick={() => setShowAddHint(true)}>
          + Add a game that isn’t listed
        </button>
        {showAddHint && (
          <p className="hint">
            Coming soon: paste a result from any game and tap its score to add it. For now, pick from the list.
          </p>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="primary" disabled={busy} onClick={create}>
          {busy
            ? 'Creating…'
            : picked.length
              ? `Create group with ${picked.length} game${picked.length === 1 ? '' : 's'}`
              : 'Create group'}
        </button>
      </div>
    </main>
  );
}
