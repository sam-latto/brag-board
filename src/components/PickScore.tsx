import { useId, useRef, useState } from 'react';
import type { SampleNumber } from '../games/sampleNumbers';
import { Chevron } from './Icons';
import { NO_NUMBER, NumberChoices, type NumberPick } from './NumberChoices';

/** A result longer than this is cut to its first few lines, so the choices aren't pushed off the screen. */
const MAX_LINES = 6;
const LINES_WHEN_CUT = 4;

interface Props {
  sample: string;
  numbers: SampleNumber[];
  likelyPuzzle: number | null;
  picked: NumberPick | null;
  onPick: (pick: NumberPick) => void;
  onBack: () => void;
  onNext: () => void;
  onPasteAnother: () => void;
  onCancel: () => void;
}

/** Step 2 of adding a game: "Which number is your score?" (docs/design/pick-score.md, option A). */
export function PickScore({
  sample,
  numbers,
  likelyPuzzle,
  picked,
  onPick,
  onBack,
  onNext,
  onPasteAnother,
  onCancel,
}: Props) {
  const questionId = useId();
  const choices = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [triedNext, setTriedNext] = useState(false);
  const lines = sample.split('\n');
  const isCut = lines.length > MAX_LINES && !showAll;

  function next() {
    if (picked !== null) {
      onNext();
      return;
    }
    setTriedNext(true);
    choices.current?.querySelector('input')?.focus();
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          Back
        </button>
        <span className="step-label">Step 2 of 3</span>
      </div>
      <h1 className="screen-title" id={questionId}>
        Which number is your score?
      </h1>
      <div className="screen-body">
        <p className="field-label">Your result</p>
        {/* Pasted text is only ever shown as text. */}
        <pre className="share">{isCut ? lines.slice(0, LINES_WHEN_CUT).join('\n') : sample}</pre>
        {isCut && (
          <button type="button" className="textbtn" onClick={() => setShowAll(true)}>
            Show all {lines.length} lines
          </button>
        )}
        <div ref={choices}>
          <NumberChoices
            labelledBy={questionId}
            numbers={numbers}
            picked={picked}
            onPick={onPick}
            noNumber={{ label: 'None of these' }}
            likelyPuzzle={likelyPuzzle}
            pickedLabel="Your score"
          />
        </div>
        <div role="status">
          {picked === NO_NUMBER && (
            <div className="notice">
              <b>This game can’t be added for now</b>
              <p>
                Brag Board can only read a score that’s written as a number. If yours is only in the emoji, there’s
                nothing for it to read.
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="screen-foot">
        {triedNext && picked === null && (
          <p className="error" role="alert">
            Pick your score first. If it isn’t listed, choose None of these.
          </p>
        )}
        {picked === NO_NUMBER ? (
          <>
            <button type="button" className="primary" onClick={onPasteAnother}>
              Paste a different result
            </button>
            <button type="button" className="textbtn" onClick={onCancel}>
              Stop adding this game
            </button>
          </>
        ) : (
          <button type="button" className="primary" onClick={next}>
            Next
          </button>
        )}
      </div>
    </main>
  );
}
