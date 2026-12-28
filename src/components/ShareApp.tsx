import { useState } from 'react';

/** The app's own address, with no invite in it. */
const appLink = () => window.location.origin;

/** Shares a link to the app, not to any group. Copies it where the browser has no Share menu. */
export function ShareApp() {
  const [status, setStatus] = useState<string | null>(null);
  const canShare = typeof navigator.share === 'function';

  async function share() {
    try {
      await navigator.share({
        title: 'Brag Board',
        text: 'Brag Board: compare scores with friends in daily games like Wordle and Connections.',
        url: appLink(),
      });
    } catch {
      // Closed without sharing: nothing to do.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(appLink());
      setStatus('✓ Link copied');
    } catch {
      setStatus(`Couldn’t copy. The link is ${appLink()}`);
    }
  }

  return (
    <>
      <h2 className="section-label">Share</h2>
      <ul className="list">
        <li>
          <button type="button" className="settings-row" onClick={canShare ? share : copy}>
            <span className="name">
              Share Brag Board
              <small>A link to the app, not to a group</small>
            </span>
            <span className="go">{canShare ? 'Share' : 'Copy link'}</span>
          </button>
        </li>
      </ul>
      {status && (
        <p className="hint" role="status">
          {status}
        </p>
      )}
      <p className="hint">To invite someone to a group, use Group settings.</p>
    </>
  );
}
