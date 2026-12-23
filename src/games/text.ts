/** Normalizes pasted text: line endings, non-breaking spaces, surrounding whitespace. */
export function normalizeShareText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/** Parses an integer that may contain thousands separators ("2,007", "2.007"). */
export function parseGroupedInt(raw: string): number {
  return Number(raw.replace(/[^\d]/g, ''));
}

/** Builds an ISO date (YYYY-MM-DD), or returns null when the date doesn't exist. */
export function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Turns a month name and day with no year ("Dec 17") into an ISO date.
 * Picks the year that puts the date closest to `today`, so "Dec 31" posted on
 * Jan 1 belongs to the previous year.
 */
export function isoDateWithoutYear(monthName: string, day: number, today: Date): string | null {
  const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1;
  if (month === 0) return null;
  const year = today.getFullYear();
  const candidates = [year - 1, year, year + 1]
    .map((y) => isoDate(y, month, day))
    .filter((d): d is string => d !== null);
  if (candidates.length === 0) return null;
  const todayMs = Date.UTC(year, today.getMonth(), today.getDate());
  const distance = (iso: string) => Math.abs(Date.parse(iso) - todayMs);
  return candidates.reduce((best, d) => (distance(d) < distance(best) ? d : best));
}

/** Formats seconds as m:ss, or h:mm:ss for an hour or more. */
export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}` : `${minutes}:${ss}`;
}

/** The lines at the start of `text` that match `row`, up to the first that doesn't. Blank lines are skipped. */
export function emojiRows(text: string, row: RegExp): string[] {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const end = lines.findIndex((line) => !row.test(line));
  return end === -1 ? lines : lines.slice(0, end);
}
