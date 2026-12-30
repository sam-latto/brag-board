// Setting up a game that isn't in the library: paste a result, pick the number that's
// the score, then name it and say which score wins. The app guesses the puzzle number.
// See docs/design/add-game.md (frames 5, 8, 11, 12), pick-score.md and game-link-custom.md.
// The pasted text is only ever shown as text.
import { useState } from 'react';
import { customGame, draftMatchText, findNumbers, suggestGameName, type NewCustomGame } from '../games/customGame';
import { describeNumbers, guessPuzzleIndex, nextPuzzleText, puzzleChoices } from '../games/sampleNumbers';
import { linkInResult } from '../games/links';
import { MAX_SHARE_LENGTH } from '../games/parseShare';
import { normalizeShareText } from '../games/text';
import type { Direction, GameDefinition } from '../games/types';
import { canReadClipboard, readClipboardText } from '../lib/copiedResult';
import { MAX_GAME_NAME, sameGameName } from '../data/validation';
import { MY_GAME_NAME_TAKEN, NAME_TAKEN } from '../data/groupGames';
import { BackButton } from './BackButton';
import { LinkField, useLinkField } from './LinkField';
import { NO_NUMBER, type NumberPick } from './NumberChoices';
import { PickScore } from './PickScore';
import { PuzzleSheet } from './PuzzleSheet';
import { useScreensUnder } from './usePhoneBack';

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

const STEPS = ['paste', 'score', 'rules'] as const;
type Step = (typeof STEPS)[number];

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
  useScreensUnder(STEPS.indexOf(step));
  const [raw, setRaw] = useState('');
  const [checked, setChecked] = useState(false);
  const [picked, setPicked] = useState<NumberPick | null>(null);
  // Set only if they change the app's guess: a number's index, or null for the date.
  const [chosenPuzzle, setChosenPuzzle] = useState<number | null | undefined>(undefined);
  const [changingPuzzle, setChangingPuzzle] = useState(false);
  const [name, setName] = useState('');
  const [direction, setDirection] = useState<Direction | null>(null);

  const sample = normalizeShareText(raw);
  const numbers = findNumbers(sample);
  const foundLink = linkInResult(sample);
  const linkField = useLinkField(foundLink?.link ?? '');
  const matchText = draftMatchText(sample);
  const knownGame = sample ? findKnown(sample, matchText) : undefined;
  const canAdd = matchText !== null && numbers.length > 0;

  function changePaste(text: string) {
    setRaw(text.slice(0, MAX_SHARE_LENGTH));
    setChecked(false);
    setPicked(null);
    setChosenPuzzle(undefined);
    setName('');
    setDirection(null);
    linkField.reset();
  }

  async function paste() {
    const text = await readClipboardText();
    if (text) changePaste(text);
  }

  function next() {
    setChecked(true);
    if (!knownGame && canAdd) {
      if (!name && matchText) setName(suggestGameName(matchText).slice(0, MAX_GAME_NAME));
      setStep('score');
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
          <BackButton disabled={saving} onClick={onCancel}>
            {forMyGames ? 'My games' : 'Games'}
          </BackButton>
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
            <p className="hint">Next you’ll pick your score. Nothing is posted.</p>
          )}

          <button type="button" className="primary" disabled={!sample || (checked && !canAdd)} onClick={next}>
            Next
          </button>
        </div>
      </main>
    );
  }

  if (step === 'score') {
    return (
      <PickScore
        sample={sample}
        numbers={describeNumbers(sample, numbers)}
        likelyPuzzle={guessPuzzleIndex(sample, numbers, null)}
        picked={picked}
        onPick={(pick) => {
          setPicked(pick);
          // Their puzzle number can't also be the score: go back to guessing.
          if (pick === chosenPuzzle) setChosenPuzzle(undefined);
        }}
        onBack={() => setStep('paste')}
        onNext={() => setStep('rules')}
        onPasteAnother={() => {
          changePaste('');
          setStep('paste');
        }}
        onCancel={onCancel}
      />
    );
  }

  // Step 3: name and rules. Step 2 only moves on with a score, and step 1 with match text.
  if (picked === null || picked === NO_NUMBER || matchText === null) return null;
  const scoreIndex = picked;
  const puzzleIndex = chosenPuzzle === undefined ? guessPuzzleIndex(sample, numbers, scoreIndex) : chosenPuzzle;
  const puzzle = puzzleIndex === null ? undefined : numbers[puzzleIndex];
  const canBePuzzle = puzzleChoices(sample, numbers, scoreIndex);
  const trimmedName = name.trim();
  const nameTaken = !saving && takenNames.some((taken) => sameGameName(taken, trimmedName));
  // Reads the sample with the rule itself, so the check shows exactly what will be saved.
  const reading = customGame({
    id: 'preview',
    name: trimmedName,
    direction: direction ?? 'lower',
    matchText,
    scoreIndex,
    puzzleIndex,
  }).parse(sample, new Date());
  const ready = trimmedName.length > 0 && !nameTaken && reading !== null;
  const shownName = trimmedName || 'This game';

  function add() {
    if (!direction || matchText === null) return;
    let url: string | null = null;
    if (linkField.value.trim()) {
      url = linkField.read();
      if (!url) return;
    }
    onDone({ name: trimmedName, direction, matchText, scoreIndex, puzzleIndex, url }, sample);
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <BackButton disabled={saving} onClick={() => setStep('score')}>
          Back
        </BackButton>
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

        {reading && (
          <>
            <h2 className="field-label" id="check-these">
              Check these
            </h2>
            <dl className="checks" aria-labelledby="check-these">
              <div>
                <dt>Score</dt>
                <dd className="value">
                  <b>{reading.display.main}</b>
                </dd>
                <dd>
                  <button
                    type="button"
                    className="textbtn"
                    aria-label="Change the score"
                    disabled={saving}
                    onClick={() => setStep('score')}
                  >
                    Change
                  </button>
                </dd>
              </div>
              <div>
                <dt>Puzzle</dt>
                <dd className="value">
                  <b>{puzzle ? puzzle.text : 'No number'}</b>
                  {puzzle
                    ? `The next one should say ${nextPuzzleText(puzzle)}.`
                    : 'One score a day, by the date you post.'}
                </dd>
                {canBePuzzle.length > 0 && (
                  <dd>
                    <button
                      type="button"
                      className="textbtn"
                      aria-label="Change the puzzle number"
                      disabled={saving}
                      onClick={() => setChangingPuzzle(true)}
                    >
                      Change
                    </button>
                  </dd>
                )}
              </div>
            </dl>
          </>
        )}
        <LinkField
          id="new-game-link"
          field={linkField}
          found={foundLink}
          foundLabel="From your result."
          emptyHint={`${foundLink ? '' : 'Your result has no link in it. '}Paste the game’s web address so people can open it from here, or add one later.`}
          isOptional
          disabled={saving}
        />
        {forMyGames ? (
          <p className="notice-line">
            <b>Check it’s right: only the link can be changed later</b>
            {shownName} goes into the shared library, so any group can pick it. Your name isn’t shown with it. Brag
            Board will spot results that contain <q className="match-text">{matchText}</q>.
          </p>
        ) : (
          <p className="hint">
            Brag Board will spot results that contain <q className="match-text">{matchText}</q>. {shownName} goes into
            the shared library, so any group can pick it. Only the link can be changed later.
          </p>
        )}
        {error}

        <button type="button" className="primary" disabled={!ready || direction === null || saving} onClick={add}>
          {saving ? 'Adding…' : `Add ${trimmedName || 'game'}`}
        </button>
      </div>
      {changingPuzzle && (
        <PuzzleSheet
          numbers={describeNumbers(sample, numbers).filter((n) => canBePuzzle.includes(n.index))}
          current={puzzleIndex}
          onChange={setChosenPuzzle}
          onClose={() => setChangingPuzzle(false)}
        />
      )}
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
