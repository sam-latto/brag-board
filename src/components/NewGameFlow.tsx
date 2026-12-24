// Setting up a game that isn't in the library: paste a result, tap its numbers,
// then name it and say which score wins. See docs/design/add-game.md (frames 5 to 8, 11, 12).
// The pasted text is only ever shown as text: each number becomes a button whose
// label is that number's text, and everything else is a plain text node.
import { useState } from 'react';
import {
  customGame,
  draftMatchText,
  findNumbers,
  splitAtNumbers,
  suggestGameName,
  type NewCustomGame,
  type NumberToken,
} from '../games/customGame';
import { MAX_SHARE_LENGTH } from '../games/parseShare';
import { normalizeShareText } from '../games/text';
import type { Direction, GameDefinition } from '../games/types';
import { canReadClipboard, readClipboardText } from '../lib/copiedResult';
import { MAX_GAME_NAME, sameGameName } from '../data/validation';
import { MY_GAME_NAME_TAKEN, NAME_TAKEN } from '../data/groupGames';
import { Chevron } from './Icons';

interface Props {
  /** The library game a paste is already from, if any (knownGameFor in selectors). */
  findKnown: (sample: string, matchText: string | null) => GameDefinition | undefined;
  /** Names already taken, including new games picked but not saved yet. */
  takenNames: string[];
  destination: Destination;
  /** Ids already in the group (or picked, while creating it), or on My games. */
  alreadyThere: string[];
  /** While the game is being saved, and why it couldn't be, if this flow is what saves it. */
  saving?: boolean;
  saveError?: string | null;
  onCancel: () => void;
  /** The paste is from a library game: pick that instead. */
  onPickExisting: (gameId: string, sample: string) => void;
  onDone: (rule: NewCustomGame, sample: string) => void;
}

/** Where the game is going: a group (no name yet while creating it), or your My games page. */
type Destination = { kind: 'group'; name: string | null } | { kind: 'my-games' };

type Step = 'paste' | 'numbers' | 'rules';

const LOWER_EXAMPLE = 'Like guesses or seconds';
const HIGHER_EXAMPLE = 'Like points';

export function NewGameFlow({
  findKnown,
  takenNames,
  destination,
  alreadyThere,
  saving = false,
  saveError = null,
  onCancel,
  onPickExisting,
  onDone,
}: Props) {
  const [step, setStep] = useState<Step>('paste');
  const [raw, setRaw] = useState('');
  const [checked, setChecked] = useState(false);
  const [scoreIndex, setScoreIndex] = useState<number | null>(null);
  const [puzzleIndex, setPuzzleIndex] = useState<number | null>(null);
  const [useDate, setUseDate] = useState(false);
  const [name, setName] = useState('');
  const [direction, setDirection] = useState<Direction | null>(null);

  const sample = normalizeShareText(raw);
  const numbers = findNumbers(sample);
  const matchText = draftMatchText(sample);
  const knownGame = sample ? findKnown(sample, matchText) : undefined;
  const canAdd = matchText !== null && numbers.length > 0;

  function changePaste(text: string) {
    setRaw(text.slice(0, MAX_SHARE_LENGTH));
    setChecked(false);
    setScoreIndex(null);
    setPuzzleIndex(null);
    setUseDate(false);
    setName('');
  }

  async function paste() {
    const text = await readClipboardText();
    if (text) changePaste(text);
  }

  function next() {
    setChecked(true);
    if (!knownGame && canAdd) {
      if (!name && matchText) setName(suggestGameName(matchText).slice(0, MAX_GAME_NAME));
      setStep('numbers');
    }
  }

  const forMyGames = destination.kind === 'my-games';
  const placeName = forMyGames ? 'My games' : destination.name;
  const error = saveError && (
    <p className="error" role="alert">
      {saveError}
    </p>
  );

  if (step === 'paste') {
    return (
      <main className="app screen">
        <div className="screen-top">
          <button type="button" className="back" disabled={saving} onClick={onCancel}>
            <Chevron dir="left" />
            {forMyGames ? 'My games' : 'Games'}
          </button>
          <span className="step-label">Step 1 of 3</span>
        </div>
        <h1 className="screen-title">Add a new game</h1>
        <p className="lede">Play it once, tap the game’s Share or Copy button, then paste the result here.</p>
        <div className="screen-body">
          <label className="field-label" htmlFor="new-game-sample">
            A shared result
          </label>
          <textarea
            id="new-game-sample"
            className="input sample-input"
            placeholder="Paste here"
            maxLength={MAX_SHARE_LENGTH}
            value={raw}
            onChange={(e) => changePaste(e.target.value)}
          />
          <div className="sheet-actions">
            {canReadClipboard() && (
              <button type="button" className="secondary" onClick={paste}>
                {raw ? 'Paste again' : 'Paste'}
              </button>
            )}
            {raw && (
              <button type="button" className="secondary" onClick={() => changePaste('')}>
                Clear
              </button>
            )}
          </div>

          {checked && knownGame ? (
            <div className="notice" role="status">
              <b>That’s {knownGame.name}</b>
              <p>
                Brag Board already knows it
                {alreadyThere.includes(knownGame.id) ? `, and it’s already in ${placeName ?? 'the group'}` : ''}.
                There’s nothing to set up.
              </p>
              {!alreadyThere.includes(knownGame.id) && (
                <button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={() => onPickExisting(knownGame.id, sample)}
                >
                  Add {knownGame.name} {placeName && `to ${placeName}`}
                </button>
              )}
              {error}
            </div>
          ) : checked && !canAdd ? (
            <div className="notice bad" role="alert">
              <b>This game can’t be added</b>
              {numbers.length === 0 ? (
                <p>This result has no numbers in it, so there’s no score to read.</p>
              ) : (
                <p>
                  Brag Board recognizes a game by the words at the start of its result, before any number. This one
                  starts with a number, so there’s nothing to go on.
                </p>
              )}
              <p>
                Try copying it again from the game’s Share button. If it always looks like this, this game can’t be
                added for now.
              </p>
            </div>
          ) : (
            <p className="hint">Next you’ll tap the number that’s the score. Nothing is posted.</p>
          )}

          <button type="button" className="primary" disabled={!sample || (checked && !canAdd)} onClick={next}>
            Next
          </button>
        </div>
      </main>
    );
  }

  if (step === 'numbers') {
    return (
      <TapNumbers
        sample={sample}
        numbers={numbers}
        scoreIndex={scoreIndex}
        puzzleIndex={puzzleIndex}
        useDate={useDate}
        onChange={(score, puzzle, date) => {
          setScoreIndex(score);
          setPuzzleIndex(puzzle);
          setUseDate(date);
        }}
        onBack={() => setStep('paste')}
        onNext={() => setStep('rules')}
      />
    );
  }

  // Step 3: name and rules. Step 2 only moves on with a score, and step 1 with match text.
  if (scoreIndex === null || matchText === null) return null;
  const trimmedName = name.trim();
  const puzzle = useDate ? null : puzzleIndex;
  const nameTaken = !saving && takenNames.some((taken) => sameGameName(taken, trimmedName));
  // The preview reads the sample with the rule itself, so it shows exactly what will be saved.
  const preview = customGame({
    id: 'preview',
    name: trimmedName,
    direction: direction ?? 'lower',
    matchText,
    scoreIndex,
    puzzleIndex: puzzle,
  }).parse(sample, new Date());
  const ready = trimmedName.length > 0 && !nameTaken && preview !== null;
  const shownName = trimmedName || 'This game';

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" disabled={saving} onClick={() => setStep('numbers')}>
          <Chevron dir="left" />
          Back
        </button>
        <span className="step-label">Step 3 of 3</span>
      </div>
      <h1 className="screen-title">Name and rules</h1>
      <div className="screen-body">
        <label className="field-label" htmlFor="new-game-name">
          Game name
          <span>
            {trimmedName.length} / {MAX_GAME_NAME}
          </span>
        </label>
        <input
          id="new-game-name"
          className="input"
          maxLength={MAX_GAME_NAME}
          value={name}
          aria-invalid={nameTaken}
          aria-describedby={nameTaken ? 'new-game-name-taken' : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {nameTaken && (
          <>
            <p id="new-game-name-taken" className="error" role="alert">
              {forMyGames ? MY_GAME_NAME_TAKEN : NAME_TAKEN}
            </p>
            {!forMyGames && (
              <button type="button" className="textbtn" onClick={onCancel}>
                Back to the list
              </button>
            )}
          </>
        )}

        <fieldset className="opts">
          <legend className="field-label">Which score wins?</legend>
          <DirectionOption
            value="lower"
            label="Lower is better"
            example={LOWER_EXAMPLE}
            current={direction}
            onPick={setDirection}
          />
          <DirectionOption
            value="higher"
            label="Higher is better"
            example={HIGHER_EXAMPLE}
            current={direction}
            onPick={setDirection}
          />
        </fieldset>

        {preview && (
          <>
            <p className="field-label">Preview</p>
            <p className="rule-preview">
              {shownName}: score {preview.display.main}
              {direction && `, ${direction} wins`}
              <span>{puzzle === null ? 'Puzzle: the date' : `Puzzle ${numbers[puzzle]?.text}`}</span>
            </p>
          </>
        )}
        {forMyGames ? (
          <p className="notice-line">
            <b>Check it’s right: it can’t be changed later</b>
            {shownName} goes into the shared library, so any group can pick it. Your name isn’t shown with it. Brag
            Board will spot results that contain <q className="match-text">{matchText}</q>.
          </p>
        ) : (
          <p className="hint">
            Brag Board will spot results that contain <q className="match-text">{matchText}</q>. {shownName} goes into
            the shared library, so any group can pick it, and it can’t be changed later.
          </p>
        )}
        {error}

        <button
          type="button"
          className="primary"
          disabled={!ready || direction === null || saving}
          onClick={() =>
            direction && onDone({ name: trimmedName, direction, matchText, scoreIndex, puzzleIndex: puzzle }, sample)
          }
        >
          {saving ? 'Adding…' : `Add ${trimmedName || 'game'}`}
        </button>
      </div>
    </main>
  );
}

function DirectionOption({
  value,
  label,
  example,
  current,
  onPick,
}: {
  value: Direction;
  label: string;
  example: string;
  current: Direction | null;
  onPick: (d: Direction) => void;
}) {
  return (
    <label className="pick">
      <input type="radio" name="direction" checked={current === value} onChange={() => onPick(value)} />
      <span className="name">
        {label}
        <small>{example}</small>
      </span>
    </label>
  );
}

interface TapProps {
  sample: string;
  numbers: NumberToken[];
  scoreIndex: number | null;
  puzzleIndex: number | null;
  useDate: boolean;
  onChange: (score: number | null, puzzle: number | null, useDate: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}

/** Step 2: the pasted result as text, with every number a button. */
function TapNumbers({ sample, numbers, scoreIndex, puzzleIndex, useDate, onChange, onBack, onNext }: TapProps) {
  const pieces = splitAtNumbers(sample, numbers);
  const puzzleDone = useDate || puzzleIndex !== null;
  const done = scoreIndex !== null && puzzleDone;
  // Next always answers: with something still to pick, it says what.
  const [triedNext, setTriedNext] = useState(false);
  const missing =
    scoreIndex === null
      ? 'Tap the number that’s your score, in the result above. If it isn’t one of the boxed numbers, this game can’t be added for now.'
      : 'Tap the puzzle number too, or tick “use the date”.';

  function next() {
    setTriedNext(true);
    if (done) onNext();
  }

  function tap(index: number) {
    if (index === scoreIndex) onChange(null, puzzleIndex, useDate);
    else if (index === puzzleIndex) onChange(scoreIndex, null, useDate);
    else if (scoreIndex === null) onChange(index, puzzleIndex, useDate);
    else onChange(scoreIndex, index, false);
  }

  const prompt =
    scoreIndex === null
      ? { title: 'Tap the score', note: 'The number that says how well you did today.' }
      : !puzzleDone
        ? {
            title: 'Now tap the puzzle number',
            note: `The number that changes each day, if there is one. Tap ${numbers[scoreIndex]?.text} again to change the score.`,
          }
        : { title: 'All set', note: 'Tap a number again to change it.' };

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          Back
        </button>
        <span className="step-label">Step 2 of 3</span>
      </div>
      <h1 className="screen-title">Tap the numbers</h1>
      <div className="screen-body">
        <p className="prompt" aria-live="polite">
          {prompt.title}
          <small>{prompt.note}</small>
        </p>
        <div className="sample" role="group" aria-label="Your pasted result. Numbers are buttons.">
          {pieces.map((piece, i) => {
            if (piece.number === undefined) return <span key={i}>{piece.text}</span>;
            const n = piece.number;
            const pickedAs = n === scoreIndex ? 'score' : n === puzzleIndex ? 'puzzle' : null;
            const label = pickedAs
              ? `${piece.text}, the ${pickedAs === 'score' ? 'score' : 'puzzle number'}`
              : `${piece.text}, number ${n + 1} of ${numbers.length}`;
            return (
              <button
                key={i}
                type="button"
                className={`num${pickedAs ? ` ${pickedAs}` : done ? ' off' : ''}`}
                aria-pressed={pickedAs !== null}
                aria-label={label}
                onClick={() => tap(n)}
              >
                {piece.text}
                {pickedAs && <i aria-hidden="true">{pickedAs}</i>}
              </button>
            );
          })}
        </div>
        <dl className="picked">
          <dt>Score</dt>
          <dd className={scoreIndex === null ? 'none' : undefined}>
            {scoreIndex === null ? 'not picked yet' : numbers[scoreIndex]?.text}
          </dd>
          <dt>Puzzle number</dt>
          <dd className={puzzleIndex === null ? 'none' : undefined}>
            {useDate ? 'the date' : puzzleIndex === null ? 'not picked yet' : numbers[puzzleIndex]?.text}
          </dd>
        </dl>
        <label className="pick nopuzzle">
          <input type="checkbox" checked={useDate} onChange={(e) => onChange(scoreIndex, null, e.target.checked)} />
          <span className="name">No puzzle number: use the date</span>
        </label>
        {triedNext && !done && (
          <p className="error" role="alert">
            {missing}
          </p>
        )}
        <button type="button" className="primary" onClick={next}>
          Next
        </button>
      </div>
    </main>
  );
}
