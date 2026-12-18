import { useState } from 'react';
import { Chevron } from '../components/Icons';
import type { Group } from '../data/types';
import { inviteLink } from '../lib/inviteCode';

interface Props {
  group: Group;
  /** True right after creating the group. */
  justCreated?: boolean;
  onDone: () => void;
}

/** Invite friends: share the link through the phone's share menu, or read out the code. */
export function Invite({ group, justCreated = false, onDone }: Props) {
  const link = inviteLink(group.inviteCode);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function';

  async function share() {
    try {
      await navigator.share({
        title: `Join ${group.name} on Brag Board`,
        text: `Join ${group.name} on Brag Board`,
        url: link,
      });
    } catch {
      // Closed without sharing: nothing to do.
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onDone}>
          <Chevron dir="left" />
          {justCreated ? 'Skip for now' : group.name}
        </button>
      </div>
      <h1 className="screen-title">{justCreated ? `${group.name} is ready!` : `Invite to ${group.name}`}</h1>
      <p className="lede">
        Send your friends the invite link. Anyone with it can join, so share it only with your group.
      </p>
      <div className="screen-body">
        <div className="button-row">
          {canShare && (
            <button type="button" className="primary" onClick={share}>
              Share invite link
            </button>
          )}
          <button type="button" className={canShare ? 'secondary' : 'primary'} onClick={copy}>
            {copied ? 'Link copied' : 'Copy link'}
          </button>
        </div>
        <h2 className="section-label">Or give them the code</h2>
        <p className="code-display" aria-label={`Invite code ${group.inviteCode.split('').join(' ')}`}>
          {group.inviteCode}
        </p>
        <p className="hint">They can type it under Join a group. Capitals and dashes don’t matter.</p>
        {justCreated && (
          <button type="button" className="secondary wide" onClick={onDone}>
            Go to {group.name}
          </button>
        )}
      </div>
    </main>
  );
}
