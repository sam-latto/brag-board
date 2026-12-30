import { shortSite } from '../games/links';
import type { GameDefinition } from '../games/types';

/** About what fits in the game column. */
const MAX_SITE = 16;

/** A game's name at the start of its row, with the site Play opens if it's a game someone added. */
export function GameRowName({ game }: { game: GameDefinition }) {
  return (
    // The whole row opens the game. The button gives keyboard and screen reader users
    // the same action: its click bubbles up to the row.
    <button type="button" className="game-btn">
      <span className="g">{game.name}</span>
      {game.site && <span className="rule site">{shortSite(game.site, MAX_SITE)}</span>}
    </button>
  );
}
