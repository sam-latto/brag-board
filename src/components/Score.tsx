import type { ParsedResult } from '../games/types';
import { formatPlace, type Placement } from '../ranking/rank';

export function ScoreText({ result }: { result: ParsedResult }) {
  const className = ['sc', result.display.kind === 'word' && 'word', result.failed && 'fail'].filter(Boolean).join(' ');
  return (
    <span className={className}>
      {result.display.main}
      {result.display.suffix && <small>{result.display.suffix}</small>}
    </span>
  );
}

/** The day's winner in a game: a finished 1st place, tied or not. */
export function isWinner(placement: Placement): boolean {
  return placement.place === 1 && !placement.failed;
}

/** The written place: 1st, =2nd, 4th fail. Finished places 1 to 3 are set bold; 4th and below are muted. */
export function PlaceBadge({ placement }: { placement: Placement }) {
  const podium = !placement.failed && placement.place <= 3;
  return (
    <span className={podium ? 'pl podium' : 'pl'}>
      {formatPlace(placement)}
      {placement.tied && <span className="sr"> (tied)</span>}
      {placement.failed && (
        <>
          {' '}
          <span className="fw">fail</span>
        </>
      )}
    </span>
  );
}
