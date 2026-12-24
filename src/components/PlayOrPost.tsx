import { gameLink } from '../games/links';
import type { GameDefinition } from '../games/types';
import { PlayLink } from './PlayLink';

/**
 * Your own empty cell for today: "Play" opens the game itself (then post with
 * "+ Post" up top). A game without a link (some that people added) shows "Post", which
 * opens the post sheet.
 */
export function PlayOrPost({ game, onPost }: { game: GameDefinition; onPost: () => void }) {
  if (gameLink(game)) {
    return (
      <PlayLink game={game} className="add">
        Play
      </PlayLink>
    );
  }
  return (
    <button
      type="button"
      className="add"
      aria-label={`Post your ${game.name} score`}
      onClick={(e) => {
        e.stopPropagation();
        onPost();
      }}
    >
      Post
    </button>
  );
}
