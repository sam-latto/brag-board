import type { GameDefinition } from '../games/types';

interface Props {
  games: GameDefinition[];
  currentId: string;
  onChange: (gameId: string) => void;
}

/** The group's games as tabs, on a game's page. */
export function GameTabs({ games, currentId, onChange }: Props) {
  return (
    <nav className="chips" aria-label="Other games">
      {games.map((g) => (
        <button
          key={g.id}
          type="button"
          aria-current={g.id === currentId ? 'page' : undefined}
          onClick={() => onChange(g.id)}
        >
          {g.name}
        </button>
      ))}
    </nav>
  );
}
