import { useEffect, useRef, useState } from 'react';
import type { SampleNumber } from '../games/sampleNumbers';
import { CloseIcon } from './Icons';
import { NO_NUMBER, NumberChoices, type NumberPick } from './NumberChoices';

interface Props {
  /** The numbers that could be the puzzle number. */
  numbers: SampleNumber[];
  /** The one in use now, or null for the date. */
  current: number | null;
  /** Only when they picked a different one. */
  onChange: (puzzleIndex: number | null) => void;
  onClose: () => void;
}

/** Changes which number the app takes as the puzzle number (docs/design/pick-score.md, frame 6). */
export function PuzzleSheet({ numbers, current, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<NumberPick>(current ?? NO_NUMBER);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="puzzle-title" onClose={onClose}>
      <div className="sheet-head">
        <h2 id="puzzle-title">Which puzzle is this?</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
          <CloseIcon />
        </button>
      </div>
      <p className="sheet-lede">
        Pick the number that goes up by one with each new puzzle. Not sure? Pick “No puzzle number”.
      </p>
      <NumberChoices
        labelledBy="puzzle-title"
        numbers={numbers}
        picked={picked}
        onPick={setPicked}
        noNumber={{ label: 'No puzzle number', note: 'One score a day, by the date you post' }}
      />
      <button
        type="button"
        className="primary"
        onClick={() => {
          const puzzleIndex = picked === NO_NUMBER ? null : picked;
          if (puzzleIndex !== current) onChange(puzzleIndex);
          dialog.current?.close();
        }}
      >
        Done
      </button>
    </dialog>
  );
}
