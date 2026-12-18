import { Chevron } from './Icons';
import { HISTORY_DAYS } from '../data/validation';
import { addDays, relativeDayName, shortDate } from '../lib/dates';

interface Props {
  day: string;
  today: string;
  onChange: (day: string) => void;
}

export function DayBar({ day, today, onChange }: Props) {
  const previous = addDays(day, -1);
  const next = addDays(day, 1);
  const isToday = day >= today;
  const isEarliest = previous < addDays(today, -HISTORY_DAYS);
  return (
    <nav className="datebar" aria-label="Choose day">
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
        <small>{shortDate(day)}</small>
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
  );
}
