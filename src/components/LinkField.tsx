import { useRef, useState } from 'react';
import { checkGameLink, type FoundLink } from '../games/links';
import { canReadClipboard, readClipboardText } from '../lib/copiedResult';

/**
 * What's in the "Link to the game" box: what they typed, or `start` until they type.
 * Problems show once they leave the box or try to save, not while they're typing.
 */
export function useLinkField(start: string) {
  const [typed, setTyped] = useState<string | null>(null);
  const [showsError, setShowsError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const value = typed ?? start;

  function change(next: string | null) {
    setTyped(next);
    setShowsError(false);
  }

  return {
    value,
    input,
    showsError,
    change,
    /** Back to `start`. */
    reset: () => change(null),
    leave: () => setShowsError(true),
    /** The address to save, tidied. If it can't be saved, points to the box and gives null. */
    read(): string | null {
      const checked = checkGameLink(value);
      if (checked.ok) return checked.url;
      setShowsError(true);
      input.current?.focus();
      return null;
    },
  };
}

interface Props {
  id: string;
  field: ReturnType<typeof useLinkField>;
  /** The link the box was filled in with, if it came from a result, and where that was. */
  found: FoundLink | null;
  foundLabel: string;
  /** Shown while the box is empty. */
  emptyHint?: string;
  /** In step 3 the box can stay empty; in the sheets it can't be saved like that. */
  isOptional?: boolean;
  disabled?: boolean;
}

/** The "Link to the game" box, with the site it opens and a way to try it (docs/design/game-link-custom.md). */
export function LinkField({ id, field, found, foundLabel, emptyHint, isOptional, disabled }: Props) {
  const { value, input, showsError, change, leave } = field;
  const isEmpty = value.trim() === '';
  const checked = isEmpty ? null : checkGameLink(value);
  const problem =
    checked && !checked.ok ? checked.error : isEmpty && !isOptional ? 'Put in the game’s web address.' : null;
  const error = showsError ? problem : null;
  const isFromResult = found !== null && value === found.link;
  const noteId = `${id}-note`;

  async function paste() {
    const text = await readClipboardText();
    if (!text) return;
    change(text.trim());
    leave(); // Pasting is finished, unlike typing: say at once if it won't work.
  }

  return (
    <div className="link-field">
      <label className="field-label" htmlFor={id}>
        Link to the game
        {isOptional && <span>Optional</span>}
      </label>
      <input
        ref={input}
        id={id}
        className="input"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        placeholder="https://"
        value={value}
        disabled={disabled}
        aria-invalid={error !== null}
        aria-describedby={noteId}
        onChange={(e) => change(e.target.value)}
        // Leaving it empty isn't a mistake yet: they may be about to tap Paste or Close.
        onBlur={() => !isEmpty && leave()}
      />
      {isEmpty && canReadClipboard() && (
        <div className="sheet-actions">
          <button type="button" className="secondary" disabled={disabled} onClick={paste}>
            Paste
          </button>
        </div>
      )}
      <div id={noteId}>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : checked?.ok ? (
          <>
            <div className="goes">
              <p className="hint">
                {isFromResult && !found.wasCut && `${foundLabel} `}Play will open <b>{checked.site}</b>.
              </p>
              <a
                className="textbtn"
                href={checked.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Try it, opens ${checked.site} outside Brag Board`}
              >
                Try it
              </a>
            </div>
            {isFromResult && found.wasCut && (
              <p className="hint">
                This is just the site from your result. The rest of the address may be personal to you. If the game is
                on another page, paste that page’s address.
              </p>
            )}
          </>
        ) : (
          isEmpty && emptyHint && <p className="hint">{emptyHint}</p>
        )}
      </div>
    </div>
  );
}
