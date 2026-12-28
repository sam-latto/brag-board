import { Chevron, ClockIcon } from './Icons';
import { HISTORY_DAYS } from '../data/validation';
import { addDays, monthAndDay, relativeDayName, shortDate } from '../lib/dates';

interface Props {
  day: string;
  today: string;
  /** The furthest back it goes. The default is as far as the app always loads. */
  earliest?: string;
  onChange: (day: string) => void;
  /** Opens the history. */
  onHistory: () => void;
}

export function DayBar({ day, today, earliest = addDays(today, -HISTORY_DAYS), onChange, onHistory }: Props) {
  const previous = addDays(day, -1);
  const next = addDays(day, 1);
  const isToday = day >= today;
  const isEarliest = previous < earliest;
  // Older days are named by their weekday, so the date doesn't repeat it.
  const isNamedByWeekday = day < addDays(today, -1);
  return (
    <div className="datebar">
      <nav aria-label="Choose day">
        <button
          type="button"
          onClick={() => onChange(previous)}
          disabled={isEarliest}
          aria-label={isEarliest ? 'Previous day (not available)' : `Previous day, ${shortDate(previous)}`}
        >
          <Chevron dir="left" size={18} />
        </button>
        <div className="day" aria-live="polite">
          <b>{relativeDayName(day, today)}</b>
          <small>{isNamedByWeekday ? monthAndDay(day) : shortDate(day)}</small>
        </div>
        <button
          type="button"
          onClick={() => onChange(next)}
          disabled={isToday}
          aria-label={isToday ? 'Next day (not available)' : `Next day, ${shortDate(next)}`}
        >
          <Chevron dir="right" size={18} />
        </button>
      </nav>
      <button type="button" className="history-btn" onClick={onHistory}>
        <ClockIcon />
        History
      </button>
    </div>
  );
}
