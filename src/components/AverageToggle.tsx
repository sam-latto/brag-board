import type { AverageKind } from '../data/history';

const KINDS: [AverageKind, string][] = [
  ['place', 'Average place'],
  ['score', 'Average score'],
];

interface Props {
  kind: AverageKind;
  onChange: (kind: AverageKind) => void;
}

/** Switches the history between average places and average scores. */
export function AverageToggle({ kind, onChange }: Props) {
  return (
    <div className="average-toggle" role="group" aria-label="Which average to show">
      {KINDS.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={value === kind} onClick={() => onChange(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}
