import { formatDuration } from './text';
import type { GameDefinition, ScoreDisplay } from './types';

type Game = Pick<GameDefinition, 'averageStyle'>;

/** To what an average is shown in: whole seconds for a time, whole numbers from 100 up, and one decimal below that. */
export function roundAverage(average: number, { averageStyle }: Game): number {
  const isWhole = averageStyle === 'time' || Math.abs(average) >= 100;
  return isWhole ? Math.round(average) : Math.round(average * 10) / 10;
}

/** How an average score is written, much like one score: "3.8/6", "0:42", "31,250". */
export function averageDisplay(average: number, game: Game): ScoreDisplay {
  const rounded = roundAverage(average, game);
  if (game.averageStyle === 'time') return { main: formatDuration(rounded) };
  const decimals = Math.abs(rounded) >= 100 ? 0 : 1;
  const main = rounded.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return { main, suffix: game.averageStyle?.suffix };
}
