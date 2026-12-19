import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { PeopleList } from '../components/PeopleList';
import type { Group } from '../data/types';
import { inviteLink } from '../lib/inviteCode';

interface Props {
  group: Group;
  /** True right after creating the group. */
  justCreated?: boolean;
  onDone: () => void;
  /** Opens adding games to this group. Any member can. Not shown when missing. */
  onAddGames?: () => void;
}

/**
 * The group's page: invite friends (share the link or read out the code), and
 * see who's in it. The person who started it can remove people here.
 */
export function Invite({ group, justCreated = false, onDone, onAddGames }: Props) {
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
        {!justCreated && <PeopleList group={group} />}
        {!justCreated && onAddGames && (
          <button type="button" className="textbtn" onClick={onAddGames}>
            + Add a game
          </button>
        )}
        {justCreated && (
          <button type="button" className="secondary wide" onClick={onDone}>
            Go to {group.name}
          </button>
        )}
      </div>
    </main>
  );
}
