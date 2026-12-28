const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'square' } as const;

const PATHS = {
  left: 'M11.5 3.5L6 9l5.5 5.5',
  right: 'M6.5 3.5L12 9l-5.5 5.5',
  down: 'M3.5 6.5L9 12l5.5-5.5',
} as const;

/** A small drawn arrow for back, next and menu buttons. Decorative: the button carries the words. */
export function Chevron({ dir, size = 16 }: { dir: keyof typeof PATHS; size?: number }) {
  return (
    <svg className="chevron" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <path d={PATHS[dir]} {...STROKE} />
    </svg>
  );
}

/** The small gear beside "Group settings". Decorative: the button carries the words. */
export function GearIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7.6" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="2.6 3.37" />
      <circle cx="10" cy="10" r="5" fill="none" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  );
}

/** The clock beside "History". Decorative: the button carries the words. */
export function ClockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M9 5v4.4l3 1.8" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** The "X" on the post sheet's close button. Decorative: the button has its own label. */
export function CloseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <path d="M4 4l10 10M14 4L4 14" {...STROKE} />
    </svg>
  );
}
