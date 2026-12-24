import { useCallback, useEffect, useRef, useState } from 'react';
import { useSuggestions, type SuggestedGame } from '../data/suggestions';
import type { GameDefinition } from '../games/types';
import { Toast, type ToastMessage } from './Toast';
import { useAddToGroup } from './useAddToGroup';

const SHOWN_AT_FIRST = 2;
const SHOWN_WITH_MORE = 5;

interface Props {
  /** Scroll to this game's card when the page opens (from the board's card). */
  focusGameId?: string;
}

/** The profile's "Suggested for you" section (docs/design/profile-v2.md). */
export function SuggestedGames({ focusGameId }: Props) {
  const { loaded, error, suggestions, hidden, hide, unhide, reload } = useSuggestions();
  const [showMore, setShowMore] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const { addTo, add, error: addError, sheet } = useAddToGroup((message) => setToast({ message }));

  // The board's card links to one game: scroll to it once.
  const focusIndex = suggestions.findIndex((s) => s.game.id === focusGameId);
  const scrolled = useRef(false);
  useEffect(() => {
    if (focusIndex < 0 || scrolled.current) return;
    scrolled.current = true;
    requestAnimationFrame(() => document.getElementById(`idea-${focusGameId}`)?.scrollIntoView({ block: 'center' }));
  }, [focusIndex, focusGameId]);

  async function notInterested(game: GameDefinition) {
    if (await hide(game.id)) setToast({ message: `${game.name} hidden`, undo: () => void unhide(game.id) });
  }

  // A focused game further down opens the longer list, so it's on the page.
  const expanded = showMore || focusIndex >= SHOWN_AT_FIRST;
  const shown = suggestions.slice(0, expanded ? Math.max(SHOWN_WITH_MORE, focusIndex + 1) : SHOWN_AT_FIRST);
  const more = Math.min(suggestions.length, SHOWN_WITH_MORE) - shown.length;
  const shownError = error ?? addError;

  return (
    <section aria-labelledby="suggested-title">
      <h2 className="section-label" id="suggested-title">
        Suggested for you
      </h2>
      {!loaded && !error && <p className="hint">Loading…</p>}
      {shownError && (
        <p className="error" role="alert">
          {shownError}{' '}
          {!loaded && (
            <button type="button" className="textbtn" onClick={() => void reload()}>
              Try again
            </button>
          )}
        </p>
      )}
      {loaded && suggestions.length === 0 && (
        <p className="hint">You’ve seen all our picks for now. New ones arrive with app updates.</p>
      )}
      {shown.length > 0 && (
        <ul className="ideas">
          {shown.map((suggested) => (
            <SuggestionCard
              key={suggested.game.id}
              suggested={suggested}
              addTo={addTo}
              onAdd={() => void add(suggested.game)}
              onNotInterested={() => void notInterested(suggested.game)}
            />
          ))}
        </ul>
      )}
      {more > 0 && (
        <button type="button" className="textbtn" onClick={() => setShowMore(true)}>
          Show {more} more
        </button>
      )}
      {hidden.length > 0 && (
        <div className="ideas-hidden">
          <p className="hint">
            {hidden.length} hidden.{' '}
            <button
              type="button"
              className="textbtn"
              aria-expanded={showHidden}
              onClick={() => setShowHidden((s) => !s)}
            >
              {showHidden ? 'Hide list' : 'Show'}
            </button>
          </p>
          {showHidden && (
            <ul className="list">
              {hidden.map((game) => (
                <li key={game.id}>
                  <span className="name">{game.name}</span>
                  <button
                    type="button"
                    className="textbtn"
                    aria-label={`Show ${game.name} again`}
                    onClick={() => void unhide(game.id)}
                  >
                    Show again
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {sheet}
      <Toast toast={toast} onDone={clearToast} />
    </section>
  );
}

interface CardProps {
  suggested: SuggestedGame;
  /** Where the add button adds to ("Lunch Crew" or "a group"), or null when you're in no group. */
  addTo: string | null;
  onAdd: () => void;
  onNotInterested: () => void;
}

function SuggestionCard({ suggested, addTo, onAdd, onNotInterested }: CardProps) {
  const { game, suggestion, link } = suggested;
  return (
    <li className="idea" id={`idea-${game.id}`}>
      <h3>{game.name}</h3>
      <p>{suggestion.line}</p>
      <div className="idea-actions">
        {link && (
          <a
            className="try"
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Try ${game.name}, opens outside Brag Board`}
          >
            Try {game.name}
          </a>
        )}
        {addTo && (
          <button type="button" className="secondary" aria-label={`Add ${game.name} to ${addTo}`} onClick={onAdd}>
            Add to {addTo}
          </button>
        )}
        <button
          type="button"
          className="textbtn quiet"
          aria-label={`Not interested in ${game.name}`}
          onClick={onNotInterested}
        >
          Not interested
        </button>
      </div>
    </li>
  );
}
