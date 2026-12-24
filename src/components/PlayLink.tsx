import type { ReactNode } from 'react';
import { gameLink } from '../games/links';
import type { GameDefinition } from '../games/types';

interface Props {
  game: Pick<GameDefinition, 'name' | 'url' | 'site'>;
  className: string;
  children: ReactNode;
}

/**
 * Opens a game itself, outside Brag Board. It opens in a new tab (Safari, or the
 * game's app, from the home-screen app) and tells the game nothing about where
 * it came from. Its tap never reaches a tappable row around it. Shows nothing
 * when the game has no safe https link.
 */
export function PlayLink({ game, className, children }: Props) {
  const href = gameLink(game);
  if (!href) return null;
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Play ${game.name}, opens ${game.site ? `${game.site} ` : ''}outside Brag Board`}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </a>
  );
}
