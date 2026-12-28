/** The local calendar day of a date, as YYYY-MM-DD. */
export function localDay(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses YYYY-MM-DD as a local date at midnight. */
export function fromDay(day: string): Date {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, amount: number): string {
  const date = fromDay(day);
  date.setDate(date.getDate() + amount);
  return localDay(date);
}

/** "Today", "Yesterday", or a weekday name for older days. */
export function relativeDayName(day: string, today: string = localDay()): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return fromDay(day).toLocaleDateString(undefined, { weekday: 'long' });
}

/** "Thu, Dec 17". */
export function shortDate(day: string): string {
  return fromDay(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

/** "Dec 17". */
export function monthAndDay(day: string): string {
  return fromDay(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** "Tue 22". */
export function weekdayAndDate(day: string): string {
  const date = fromDay(day);
  return `${date.toLocaleDateString(undefined, { weekday: 'short' })} ${date.getDate()}`;
}

/** "7:42 AM". */
export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
