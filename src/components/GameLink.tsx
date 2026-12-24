// The link on a game's own page: Play, or for the person who added the game, a way to
// add, change or remove it (docs/design/game-link-custom.md).
import { useEffect, useRef, useState } from 'react';
import { myPosts } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { AppState } from '../data/types';
import { gameLink, linkInResult, shortSite, shownLink } from '../games/links';
import type { GameDefinition } from '../games/types';
import { CloseIcon } from './Icons';
import { LinkField, useLinkField } from './LinkField';
import { PlayLink } from './PlayLink';
import type { ToastMessage } from './Toast';

const MAX_SITE_ON_BUTTON = 26;

interface Props {
  game: GameDefinition;
  showToast: (toast: ToastMessage) => void;
}

const addedByMe = (state: AppState, game: GameDefinition) => state.addedGameIds.includes(game.id);

/** Top right of a game's page: "Play Chainle", or "Add a link" if it has none and you added the game. */
export function PlayOrAddLink({ game, showToast }: Props) {
  const state = useAppState();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {gameLink(game) ? (
        <PlayLink game={game} className="play">
          <span className="play-name">Play {game.name}</span>
          {game.site && <small>{shortSite(game.site, MAX_SITE_ON_BUTTON)}</small>}
        </PlayLink>
      ) : (
        addedByMe(state, game) && (
          <button type="button" className="play" onClick={() => setIsOpen(true)}>
            Add a link
          </button>
        )
      )}
      {isOpen && <LinkSheet game={game} showToast={showToast} onClose={() => setIsOpen(false)} />}
    </>
  );
}

/** At the end of a game's page: "Change the link", only for the person who added the game. */
export function ChangeLink({ game, showToast }: Props) {
  const state = useAppState();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      {gameLink(game) && addedByMe(state, game) && (
        <div className="page-end">
          <button type="button" className="textbtn" onClick={() => setIsOpen(true)}>
            Change the link
          </button>
          <p className="hint">Only you can change it, because you added {game.name}.</p>
        </div>
      )}
      {isOpen && <LinkSheet game={game} showToast={showToast} onClose={() => setIsOpen(false)} />}
    </>
  );
}

/** Adds a game's first link, or changes or removes the one it has. */
function LinkSheet({ game, showToast, onClose }: Props & { onClose: () => void }) {
  const state = useAppState();
  const { setGameLink } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  // As it was when the sheet opened: saving changes the game while the sheet is still closing.
  const [current] = useState(() => gameLink(game));
  // Only from your own results: someone else's could lead anywhere.
  const [found] = useState(() => (current ? null : linkInMyResults(state, game)));
  const field = useLinkField(current ? shownLink(current) : (found?.link ?? ''));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function save(link: string | null, toast: ToastMessage) {
    setError(null);
    setIsSaving(true);
    const saved = await setGameLink(game.id, link);
    setIsSaving(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    dialog.current?.close();
    showToast(toast);
  }

  async function putBack(link: string) {
    const saved = await setGameLink(game.id, link);
    showToast({ message: saved.ok ? 'Link put back' : saved.error });
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="link-title" onClose={onClose}>
      <div className="sheet-head">
        <h2 id="link-title">{current ? 'Change the link' : 'Add a link'}</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
          <CloseIcon />
        </button>
      </div>
      <p className="sheet-lede">
        {current
          ? `This changes the Play button for everyone who plays ${game.name}.`
          : `Everyone who plays ${game.name} gets a Play button that opens it.`}
      </p>
      <LinkField id="game-link" field={field} found={found} foundLabel="From your last result." disabled={isSaving} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="primary"
        disabled={isSaving}
        onClick={() => {
          const link = field.read();
          if (link) void save(link, { message: 'Link saved' });
        }}
      >
        {isSaving ? 'Saving…' : 'Save link'}
      </button>
      {current && (
        <div className="sheet-foot">
          <button
            type="button"
            className="textbtn danger"
            disabled={isSaving}
            onClick={() => void save(null, { message: 'Link removed', undo: () => void putBack(current) })}
          >
            Remove link
          </button>
        </div>
      )}
    </dialog>
  );
}

/** The site in the newest of your results for a game that has one. */
function linkInMyResults(state: AppState, game: GameDefinition) {
  for (const post of myPosts(state, game.id)) {
    const found = linkInResult(post.text);
    if (found) return found;
  }
  return null;
}
