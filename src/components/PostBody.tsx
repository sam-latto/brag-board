import { useState } from 'react';
import { useStoreActions } from '../data/store';
import type { Post } from '../data/types';
import { PhotoViewer } from './PhotoViewer';
import { ScreenshotInput } from './ScreenshotInput';

interface Props {
  post: Post;
  /** What the screenshot is called, e.g. "Maya’s screenshot". */
  screenshotLabel: string;
  /** Your own post: you can add a screenshot if it has none. */
  isMine: boolean;
}

/** A post's full shared result as pasted, with its screenshot (tap to open) or a way to add one. */
export function PostBody({ post, screenshotLabel, isMine }: Props) {
  const { attachScreenshot } = useStoreActions();
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addScreenshot(screenshot: Blob) {
    const saved = await attachScreenshot(post.id, screenshot);
    setError(saved.ok ? null : saved.error);
  }

  return (
    <>
      <div className="card-body">
        {/* Shared text is rendered as plain text: React escapes it, and links stay unclickable. */}
        <pre className="share">{post.text}</pre>
        {post.screenshotUrl ? (
          <button
            type="button"
            className="thumb"
            aria-label={`Open ${screenshotLabel}`}
            onClick={() => setViewing(true)}
          >
            <img src={post.screenshotUrl} alt="" />
          </button>
        ) : (
          isMine && (
            <ScreenshotInput className="attach" onPicked={addScreenshot}>
              + Add a screen&shy;shot
            </ScreenshotInput>
          )
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {viewing && post.screenshotUrl && (
        <PhotoViewer url={post.screenshotUrl} label={screenshotLabel} onClose={() => setViewing(false)} />
      )}
    </>
  );
}
