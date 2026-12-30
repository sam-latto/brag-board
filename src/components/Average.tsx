import type { AverageKind, MemberFinishes } from '../data/history';
import { averageDisplay } from '../games/averageScore';
import type { GameDefinition, ScoreDisplay } from '../games/types';
import { Dash } from './Dash';

interface Props {
  game: GameDefinition;
  kind: AverageKind;
  row: MemberFinishes;
}

/** Someone's average place or score in a game, or a dash if they didn't play or haven't enough days for one yet. */
export function Average({ game, kind, row: { finishes, average, isBest } }: Props) {
  if (!finishes) return <Dash />;
  if (average === null) return <Dash meaning="no average yet" />;
  const { main, suffix }: ScoreDisplay =
    kind === 'score' ? averageDisplay(average, game) : { main: average.toFixed(1) };
  return (
    // The best is set much heavier, as well as on the wash, so it never relies on colour.
    <span className={isBest ? 'average best' : 'average'}>
      {main}
      {suffix && <small>{suffix}</small>}
      {isBest && <span className="sr">, best</span>}
    </span>
  );
}
