import { useEffect, useMemo, useRef, useState } from 'react';
import { checkNewPost } from '../data/posting';
import { postableGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { MAX_SHARE_LENGTH, parseShare } from '../games/parseShare';
import { canReadClipboard, readClipboardText } from '../lib/copiedResult';
import { localDay } from '../lib/dates';
import { useBlobWithUrl } from '../lib/useBlobWithUrl';
import { CloseIcon } from './Icons';
import { ScoreText } from './Score';
import { ScreenshotInput } from './ScreenshotInput';

/** What's in the sheet, to bring back after setting up the Shortcut. */
export interface PostDraft {
  text: string;
  screenshot?: Blob;
}

interface ShareMenuHintProps {
  isUnfinished: boolean;
  onSetUp: (draft: PostDraft) => void;
  onNotNow: () => void;
}

interface Props {
  initialText: string;
  initialScreenshot?: Blob;
  /** Fills the box when it arrives, unless the box has text by then. */
  copiedResult?: Promise<string>;
  /** iPhone, Shortcut not connected: offer it under the Post button (docs/design/shortcut-card.md). */
  shareMenuHint?: ShareMenuHintProps;
  onClose: () => void;
}

const REASON_TEXT = {
  empty: null,
  'too-long': 'That’s too long to be a game result.',
  unrecognized: 'Brag Board doesn’t recognize that game yet. Check you pasted the whole result.',
} as const;

/** Paste or share a result, check what was read, optionally add a screenshot, and post. */
export function PostScoreSheet({ initialText, initialScreenshot, copiedResult, shareMenuHint, onClose }: Props) {
  const state = useAppState();
  const { addPost } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(initialText);
  const [screenshot, setScreenshot] = useBlobWithUrl(initialScreenshot);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  useEffect(() => {
    let stillShown = true;
    void copiedResult?.then((copied) => {
      if (stillShown && copied) setText((current) => current || copied);
    });
    return () => {
      stillShown = false;
    };
  }, [copiedResult]);

  const games = useMemo(() => postableGames(state), [state]);
  const outcome = parseShare(text, games);
  const game = outcome.ok ? games.find((g) => g.id === outcome.result.gameId) : undefined;
  const check =
    outcome.ok && game ? checkNewPost(state, state.currentMemberId, game, outcome.result, localDay()) : undefined;
  const problem = !outcome.ok ? REASON_TEXT[outcome.reason] : check && !check.ok ? check.error : saveError;
  const canPost = outcome.ok && check?.ok === true && !saving;

  async function pasteFromClipboard() {
    // '' if the person declined or the browser blocked it; they can still paste by hand.
    const pasted = await readClipboardText();
    if (pasted) setText(pasted.slice(0, MAX_SHARE_LENGTH));
  }

  async function post() {
    if (!outcome.ok) return;
    setSaving(true);
    const saved = await addPost({ text: outcome.text, result: outcome.result, screenshot: screenshot?.blob });
    setSaving(false);
    if (saved.ok) dialog.current?.close();
    else setSaveError(saved.error);
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="post-title" onClose={onClose}>
      <div className="sheet-head">
        <h2 id="post-title">Post a score</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialog.current?.close()}>
          <CloseIcon />
        </button>
      </div>

      <label className="field" htmlFor="share-text">
        Your shared result
      </label>
      <textarea
        id="share-text"
        value={text}
        maxLength={MAX_SHARE_LENGTH}
        placeholder="Tap Share or Copy in the game, then paste here"
        onChange={(e) => {
          setText(e.target.value);
          setSaveError(null);
        }}
      />
      {canReadClipboard() && (
        <div className="sheet-actions">
          <button type="button" className="secondary" onClick={pasteFromClipboard}>
            Paste
          </button>
        </div>
      )}

      {outcome.ok && game && (
        <div className="preview" aria-live="polite">
          <div>
            <span className="g">{game.name}</span>
            <small>Puzzle {outcome.result.puzzleId}</small>
            {outcome.result.note && <small>{outcome.result.note}</small>}
          </div>
          <ScoreText result={outcome.result} />
        </div>
      )}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}

      {screenshot ? (
        <div className="preview-shot">
          <img src={screenshot.url} alt="Your screenshot" />
          Screenshot attached
          <button type="button" className="secondary" onClick={() => setScreenshot(undefined)}>
            Remove
          </button>
        </div>
      ) : (
        <div className="sheet-actions sheet-actions-last">
          <ScreenshotInput className="file-btn" onPicked={setScreenshot}>
            + Screenshot (optional)
          </ScreenshotInput>
        </div>
      )}

      <button type="button" className="primary" disabled={!canPost} onClick={post}>
        {saving ? 'Posting…' : 'Post'}
      </button>
      {shareMenuHint && outcome.ok && (
        <p className="post-hint share-hint">
          {shareMenuHint.isUnfinished
            ? 'Posting from the Share menu isn’t connected yet.'
            : 'Faster next time: post straight from the game’s Share menu.'}{' '}
          <button
            type="button"
            className="textbtn"
            // Leaving mid-save would bring back a score that's already posted.
            disabled={saving}
            onClick={() => shareMenuHint.onSetUp({ text, screenshot: screenshot?.blob })}
          >
            {shareMenuHint.isUnfinished ? 'Finish' : 'Set it up'}
          </button>{' '}
          <button type="button" className="textbtn" onClick={shareMenuHint.onNotNow}>
            Not now
          </button>
        </p>
      )}
    </dialog>
  );
}
