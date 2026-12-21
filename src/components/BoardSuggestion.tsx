import { useMemo, useState } from 'react';
import { useSuggestions } from '../data/suggestions';
import { boardSuggestionDue, closeBoardSuggestion, takeBoardSuggestion } from '../lib/boardSuggestion';
import { CloseIcon } from './Icons';

interface Props {
  memberId: string;
  today: string;
  /** Opens the profile at this game's card. */
  onOpen: (gameId: string) => void;
}

/**
 * "A game you might like", under the board's last game row: at most once a week,
 * one game, linking to the profile (docs/design/profile-v2.md, frame 7). Show it
 * only once you've posted today.
 */
export function BoardSuggestion({ memberId, today, onOpen }: Props) {
  const due = useMemo(() => boardSuggestionDue(memberId, today), [memberId, today]);
  const { loaded, suggestions } = useSuggestions(due);
  const [closed, setClosed] = useState(false);

  // Taking a game records it, so it's done once per list; the same day gives the same game.
  const ids = suggestions.map((s) => s.game.id).join(' ');
  const gameId = useMemo(
    () => (due && loaded ? takeBoardSuggestion(memberId, today, ids.split(' ').filter(Boolean)) : null),
    [due, loaded, ids, memberId, today],
  );

  const suggested = suggestions.find((s) => s.game.id === gameId);
  if (!suggested || closed) return null;

  return (
    <aside className="board-idea" aria-label="A game you might like">
      <span className="k">A game you might like</span>
      <p className="t">
        {suggested.game.name}: {suggested.suggestion.short}
      </p>
      <button type="button" className="textbtn" onClick={() => onOpen(suggested.game.id)}>
        See it in your profile
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Not now, hide this"
        onClick={() => {
          closeBoardSuggestion(memberId);
          setClosed(true);
        }}
      >
        <CloseIcon />
      </button>
    </aside>
  );
}
