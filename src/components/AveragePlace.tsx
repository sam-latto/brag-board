import type { MemberFinishes } from '../data/history';
import { plural } from '../lib/plural';
import { DidntPlay } from './DidntPlay';

/** Someone's average place in a game. Before there is one: how many days count so far, or a dash if they didn't play. */
export function AveragePlace({ finishes, average, isBest }: MemberFinishes) {
  if (!finishes) return <DidntPlay />;
  if (average === null) return <span className="few">{plural(finishes.days, 'day')}</span>;
  return (
    // The best is set much heavier, as well as on the wash, so it never relies on colour.
    <span className={isBest ? 'average best' : 'average'}>
      {average.toFixed(1)}
      {isBest && <span className="sr">, best</span>}
    </span>
  );
}
