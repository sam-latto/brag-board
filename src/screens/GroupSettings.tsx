import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { PeopleList } from '../components/PeopleList';
import { groupGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { Group } from '../data/types';
import { inviteLink, inviteMessage } from '../lib/inviteCode';

interface Props {
  group: Group;
  /** True right after creating the group: only the invite is shown. */
  justCreated?: boolean;
  onDone: () => void;
  /** Opens adding games to this group. Any member can. Not shown when missing. */
  onAddGames?: () => void;
  /** After leaving the group. */
  onLeft: () => void;
}

/**
 * The group's settings: invite friends (share the link or read out the code),
 * who's in it, its games, and leaving it. The person who started it can remove
 * people here.
 */
export function GroupSettings({ group, justCreated = false, onDone, onAddGames, onLeft }: Props) {
  const state = useAppState();
  if (justCreated) return <JustCreated group={group} onDone={onDone} />;

  const starterName = state.members.find((m) => m.id === group.createdBy)?.name;
  const startedBy =
    group.createdBy === state.currentMemberId ? 'You started it.' : starterName && `Started by ${starterName}.`;
  const games = groupGames(state, group);

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onDone}>
          <Chevron dir="left" />
          {group.name}
        </button>
      </div>
      <h1 className="screen-title">Group settings</h1>
      <p className="lede">
        {group.name}.{startedBy && ` ${startedBy}`}
      </p>
      <div className="screen-body">
        <h2 className="section-label">Invite people</h2>
        <InviteButtons group={group} />
        <PeopleList group={group} />
        <h2 className="section-label">
          Games <small>{games.length}</small>
        </h2>
        <p className="group-games">{games.map((g) => g.name).join(', ') || 'No games yet.'}</p>
        {onAddGames && (
          <button type="button" className="textbtn" onClick={onAddGames}>
            + Add a game
          </button>
        )}
        <LeaveGroup group={group} onLeft={onLeft} />
      </div>
    </main>
  );
}

/** Right after creating a group: only the invite, then on to the board. */
function JustCreated({ group, onDone }: { group: Group; onDone: () => void }) {
  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onDone}>
          <Chevron dir="left" />
          Skip for now
        </button>
      </div>
      <h1 className="screen-title">{group.name} is ready!</h1>
      <p className="lede">Send your friends the invite link.</p>
      <div className="screen-body">
        <InviteButtons group={group} />
        <button type="button" className="secondary wide" onClick={onDone}>
          Go to {group.name}
        </button>
      </div>
    </main>
  );
}

/** Share or copy the invite link, or read out the code. */
function InviteButtons({ group }: { group: Group }) {
  const link = inviteLink(group.inviteCode);
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function';

  async function share() {
    try {
      await navigator.share({
        title: `Join ${group.name} on Brag Board`,
        text: inviteMessage(group.name),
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
    <>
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
      <p className="code-display" aria-label={`Invite code ${group.inviteCode.split('').join(' ')}`}>
        {group.inviteCode}
      </p>
      <p className="hint">
        Or read them the code. They type it under Join a group. Capitals and dashes don’t matter. Anyone with the link
        or code can join, so share it only with your group.
      </p>
    </>
  );
}

/** "Leave Lunch Crew", which asks first. */
function LeaveGroup({ group, onLeft }: { group: Group; onLeft: () => void }) {
  const { leaveGroup } = useStoreActions();
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastOne = group.memberIds.length === 1;

  async function leave() {
    setLeaving(true);
    const left = await leaveGroup(group.id);
    setLeaving(false);
    if (left.ok) {
      onLeft();
      return;
    }
    setConfirming(false);
    setError(left.error);
  }

  return (
    <div className="leave-group">
      {confirming ? (
        <p>
          <button type="button" className="textbtn danger" disabled={leaving} onClick={leave}>
            {lastOne ? 'Leave (you’re the last one)' : 'Yes, leave'}
          </button>{' '}
          <button type="button" className="textbtn" disabled={leaving} onClick={() => setConfirming(false)}>
            Keep
          </button>
        </p>
      ) : (
        <button type="button" className="textbtn danger" onClick={() => setConfirming(true)}>
          Leave {group.name}
        </button>
      )}
      <p className="hint">Your scores stay yours and still show in your other groups.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
