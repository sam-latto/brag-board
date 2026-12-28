import type { MemberFinishes } from '../data/history';
import { Dash } from './Dash';

/** Someone's average place in a game, or a dash if they didn't play or haven't enough days for one yet. */
export function AveragePlace({ finishes, average, isBest }: MemberFinishes) {
  if (!finishes) return <Dash />;
  if (average === null) return <Dash meaning="no average yet" />;
  return (
    // The best is set much heavier, as well as on the wash, so it never relies on colour.
    <span className={isBest ? 'average best' : 'average'}>
      {average.toFixed(1)}
      {isBest && <span className="sr">, best</span>}
    </span>
  );
}
