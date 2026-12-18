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

const MEDALS = ['🥇', '🥈', '🥉'];

export function PlaceBadge({ placement }: { placement: Placement }) {
  const medal = placement.failed ? undefined : MEDALS[placement.place - 1];
  const className = medal ? `pl p${placement.place}` : 'pl';
  return (
    <span className={className}>
      {medal && <span aria-hidden="true">{medal} </span>}
      {formatPlace(placement)}
      {placement.tied && <span className="sr"> (tied)</span>}
      {placement.failed && ' · fail'}
    </span>
  );
}
