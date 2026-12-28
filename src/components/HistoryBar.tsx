import { firstDay, hasOlderDays, type GroupHistory, type HistoryRange } from '../data/history';
import { monthAndDay } from '../lib/dates';
import { Chevron } from './Icons';

interface Props {
  /** Null while it loads, or if it couldn't. */
  history: GroupHistory | null;
  loading: boolean;
  range: HistoryRange;
  today: string;
  onRangeChange: (range: HistoryRange) => void;
  /** Back to the day's scores. */
  onScores: () => void;
}

/** Takes the day bar's place in the history: back to the scores, and which days are showing. */
export function HistoryBar({ history, loading, range, today, onRangeChange, onScores }: Props) {
  const since = history && !hasOlderDays(history, today) ? firstDay(history) : null;
  return (
    <div className="historybar">
      <button type="button" className="back" onClick={onScores}>
        <Chevron dir="left" />
        Scores
      </button>
      <b>{range === 'all' || since ? 'All time' : 'Last 30 days'}</b>
      <span className="range">
        {loading ? (
          <span className="count" role="status">
            Loading…
          </span>
        ) : since ? (
          <span className="count">since {monthAndDay(since)}</span>
        ) : (
          history &&
          firstDay(history) && (
            <button type="button" className="textbtn" onClick={() => onRangeChange(range === 'all' ? 'recent' : 'all')}>
              {range === 'all' ? 'Last 30 days' : 'See all time'}
            </button>
          )
        )}
      </span>
    </div>
  );
}
