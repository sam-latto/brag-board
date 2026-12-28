import { useEffect, useRef, useState } from 'react';
import type { PostOffer } from '../data/posting';
import { useStoreActions } from '../data/store';
import { CloseIcon } from './Icons';
import { ScoreText } from './Score';

interface Props {
  offer: PostOffer;
  /** Closed, with whether the score was posted. */
  onClose: (posted: boolean) => void;
}

/** After adding a game to My games: offers to post the result that was pasted to add it. */
export function OfferPostSheet({ offer: { game, text, result, dayName }, onClose }: Props) {
  const { addPost } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const posted = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function post() {
    setSaving(true);
    const saved = await addPost({ text, result, route: 'paste' });
    setSaving(false);
    if (saved.ok) {
      posted.current = true;
      dialog.current?.close();
    } else {
      setError(saved.error);
    }
  }

  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="offer-title" onClose={() => onClose(posted.current)}>
      <div className="sheet-head">
        <h2 id="offer-title">{game.name} is added</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
          <CloseIcon />
        </button>
      </div>
      <p className="sheet-lede">Is the result you pasted from {dayName}? Post it as your first score.</p>
      <div className="preview">
        <div>
          <span className="g">{game.name}</span>
          <small>Puzzle {result.puzzleId}</small>
        </div>
        <ScoreText result={result} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="primary" disabled={saving} onClick={post}>
        {saving ? 'Posting…' : `Post ${result.display.main} for ${dayName}`}
      </button>
      <div className="sheet-foot">
        <button type="button" className="textbtn" onClick={close}>
          Not now
        </button>
      </div>
    </dialog>
  );
}
