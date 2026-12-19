// The searchable list of library games, used when creating a group and when
// adding games to one. See docs/design/add-game.md (frames 4 and 9).
import { useState } from 'react';
import { BUILTIN_GAMES } from '../games/builtins';
import { ruleLabelFor, type NewCustomGame } from '../games/customGame';
import type { GameDefinition } from '../games/types';

const builtinIds = new Set(BUILTIN_GAMES.map((g) => g.id));

interface Props {
  library: GameDefinition[];
  /** Games already in the group: ticked, greyed and locked. */
  inGroup?: string[];
  picked: string[];
  onToggle: (gameId: string) => void;
  /** New games set up here but not saved yet, shown ticked at the top. */
  newGames: NewCustomGame[];
  onRemoveNew: (index: number) => void;
  /** No more games fit: unticked ones can't be ticked. */
  full?: boolean;
  onAddNew: () => void;
  /** What a ticked game says: "Added" while creating a group, "Adding" for an existing one. */
  pickedTag?: string;
}

export function GamePicker({
  library,
  inGroup = [],
  picked,
  onToggle,
  newGames,
  onRemoveNew,
  full,
  onAddNew,
  pickedTag = 'Added',
}: Props) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = library.filter((g) => g.name.toLowerCase().includes(query));
  const sections = [
    { label: 'Built-in', games: matches.filter((g) => builtinIds.has(g.id)) },
    { label: 'Added by other groups', games: matches.filter((g) => !builtinIds.has(g.id)) },
  ].filter((s) => s.games.length > 0);

  return (
    <>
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

      {newGames.length > 0 && (
        <section>
          <h2 className="section-label">Just added</h2>
          <ul className="pick-list">
            {newGames.map((rule, i) => (
              <li key={`${rule.name}-${i}`}>
                <label className="pick">
                  <input type="checkbox" checked onChange={() => onRemoveNew(i)} />
                  <span className="name">
                    {rule.name}
                    <small>{ruleLabelFor(rule.direction)}</small>
                  </span>
                  <span className="tag new">New</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sections.map((section) => (
        <section key={section.label}>
          <h2 className="section-label">{section.label}</h2>
          <ul className="pick-list">
            {section.games.map((game) => {
              const locked = inGroup.includes(game.id);
              const on = locked || picked.includes(game.id);
              return (
                <li key={game.id}>
                  <label className={`pick${locked ? ' in' : ''}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={locked || (full && !on)}
                      onChange={() => onToggle(game.id)}
                    />
                    <span className="name">
                      {game.name}
                      <small>{game.ruleLabel}</small>
                    </span>
                    {locked ? <span className="tag">In group</span> : on && <span className="tag">{pickedTag}</span>}
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {sections.length === 0 && <p className="hint">No saved game matches “{search.trim()}”.</p>}

      <button type="button" className="textbtn" disabled={full} onClick={onAddNew}>
        + Add a game that isn’t listed
      </button>
    </>
  );
}
