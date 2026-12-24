import { shortSite } from '../games/links';
import type { GameDefinition } from '../games/types';

/** About what fits in the game column. */
const MAX_SITE = 16;

/** A game's name at the start of its row, with which score wins and, for a game someone added, the site Play opens. */
export function GameRowName({ game }: { game: GameDefinition }) {
  return (
    // The whole row opens the game. The button gives keyboard and screen reader users
    // the same action: its click bubbles up to the row.
    <button type="button" className="game-btn">
      <span className="g">{game.name}</span>
      <span className="rule">{game.ruleLabel}</span>
      {game.site && <span className="rule site">{shortSite(game.site, MAX_SITE)}</span>}
    </button>
  );
}
