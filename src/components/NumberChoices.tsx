import { useId, useState, type ReactNode } from 'react';
import type { ExtraKind, SampleNumber } from '../games/sampleNumbers';

/** The choice that isn't a number: "None of these", or "No puzzle number". */
export const NO_NUMBER = 'none';
export type NumberPick = number | typeof NO_NUMBER;

interface Props {
  /** The id of the heading that asks the question. */
  labelledBy: string;
  numbers: SampleNumber[];
  picked: NumberPick | null;
  onPick: (pick: NumberPick) => void;
  /** The last choice, after the numbers. */
  noNumber: { label: string; note?: string };
  /** The likely puzzle number, marked so nobody takes it for the score. */
  likelyPuzzle?: number | null;
  /** Shown beside the picked number, so the pick isn't marked by colour alone. */
  pickedLabel?: string;
}

const EXTRA_NAMES: Record<ExtraKind, { one: string; many: string }> = {
  date: { one: 'a date', many: 'dates' },
  link: { one: 'a link', many: 'links' },
  total: { one: 'a total', many: 'totals' },
};

/** "6 more numbers, from dates, links and totals" */
function moreLabel(extras: SampleNumber[]): string {
  if (extras.length === 1) return `1 more number, from ${EXTRA_NAMES[extras[0]!.extra!].one}`;
  const kinds = (['date', 'link', 'total'] as const).filter((kind) => extras.some((n) => n.extra === kind));
  const names = kinds.map((kind) => EXTRA_NAMES[kind].many);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `${extras.length} more numbers, from ${list}`;
}

/** A pasted result's numbers as large radio choices, each with the words around it. */
export function NumberChoices({
  labelledBy,
  numbers,
  picked,
  onPick,
  noNumber,
  likelyPuzzle = null,
  pickedLabel,
}: Props) {
  const name = useId();
  const main = numbers.filter((n) => !n.extra);
  // With nothing else to choose from, numbers from dates, links and totals are listed straight away.
  const listed = main.length > 0 ? main : numbers;
  const extras = main.length > 0 ? numbers.filter((n) => n.extra) : [];
  const [startOpen] = useState(() => extras.some((n) => n.index === picked));

  const choice = (value: NumberPick, content: ReactNode) => (
    <label key={value} className="pick number">
      <input type="radio" name={name} checked={picked === value} onChange={() => onPick(value)} />
      <span className="name">{content}</span>
      {pickedLabel && picked === value && value !== NO_NUMBER && <span className="yours">{pickedLabel}</span>}
    </label>
  );

  const numberChoice = (n: SampleNumber) =>
    choice(
      n.index,
      <>
        <span className="value">{n.text}</span>{' '}
        <small>
          {n.under ? (
            <>Under “{n.under}”</>
          ) : (
            <>
              {n.before}
              <b>{n.text}</b>
              {n.after}
            </>
          )}
        </small>
        {n.index === likelyPuzzle && <small className="hint-line"> Looks like the puzzle number</small>}
        {n.note && <small className="hint-line"> {n.note}</small>}
      </>,
    );

  return (
    <fieldset className="opts numbers" aria-labelledby={labelledBy}>
      {listed.map(numberChoice)}
      {choice(
        NO_NUMBER,
        <>
          {noNumber.label}
          {noNumber.note && <small> {noNumber.note}</small>}
        </>,
      )}
      {extras.length > 0 && (
        <details className="more-numbers" open={startOpen}>
          <summary>{moreLabel(extras)}</summary>
          {extras.map(numberChoice)}
        </details>
      )}
    </fieldset>
  );
}
