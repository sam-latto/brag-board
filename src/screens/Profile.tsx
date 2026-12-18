import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { groupGames, myGroups } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';

interface Props {
  backLabel: string;
  onBack: () => void;
  onEditName: () => void;
  onInvite: (groupId: string) => void;
  onCreateOrJoin: () => void;
  /** iPhone only, when the Shortcut is available. */
  onShareMenu?: () => void;
  /** Whether this phone has made a posting key. */
  shareMenuSetUp?: boolean;
}

/** Display name, and groups to invite friends to or leave. */
export function Profile({
  backLabel,
  onBack,
  onEditName,
  onInvite,
  onCreateOrJoin,
  onShareMenu,
  shareMenuSetUp = false,
}: Props) {
  const state = useAppState();
  const { leaveGroup } = useStoreActions();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  const [confirmLeave, setConfirmLeave] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  async function leave(groupId: string) {
    setLeaving(true);
    const left = await leaveGroup(groupId);
    setLeaving(false);
    setConfirmLeave(null);
    setError(left.ok ? null : left.error);
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          {backLabel}
        </button>
      </div>
      <h1 className="screen-title">Profile</h1>
      <div className="screen-body">
        <div className="row-between">
          <div>
            <div className="me-name">{me?.name}</div>
            <div className="me-sub">Shown on your groups’ boards</div>
          </div>
          <button type="button" className="textbtn" onClick={onEditName}>
            Edit name
          </button>
        </div>

        <h2 className="section-label">My groups</h2>
        <ul className="list">
          {myGroups(state).map((group) => {
            const lastOne = group.memberIds.length === 1;
            return (
              <li key={group.id}>
                <span className="name">
                  {group.name}
                  <small>
                    {group.memberIds.length} {group.memberIds.length === 1 ? 'person' : 'people'},{' '}
                    {plural(groupGames(state, group).length, 'game')}
                  </small>
                </span>
                {confirmLeave === group.id ? (
                  <span>
                    <button type="button" className="textbtn danger" disabled={leaving} onClick={() => leave(group.id)}>
                      {lastOne ? 'Leave (you’re the last one)' : 'Yes, leave'}
                    </button>{' '}
                    <button type="button" className="textbtn" onClick={() => setConfirmLeave(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <span>
                    <button type="button" className="textbtn" onClick={() => onInvite(group.id)}>
                      Invite
                    </button>{' '}
                    <button
                      type="button"
                      className="textbtn"
                      aria-label={`Leave ${group.name}`}
                      onClick={() => setConfirmLeave(group.id)}
                    >
                      Leave
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <button type="button" className="textbtn" onClick={onCreateOrJoin}>
          + Create or join a group
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {onShareMenu && (
          <>
            <h2 className="section-label">Posting</h2>
            <ul className="list">
              <li>
                <button type="button" className="settings-row" onClick={onShareMenu}>
                  <span className="name">
                    Post from the Share menu
                    <small>{shareMenuSetUp ? 'Set up on this phone' : 'Not set up. Skip the copy and paste.'}</small>
                  </span>
                  <Chevron dir="right" />
                </button>
              </li>
            </ul>
          </>
        )}

        <h2 className="section-label">Account</h2>
        <p className="hint">
          Your account is saved on this phone, with no email or password. If you get a new phone or delete the app,
          you’ll start a new account and can rejoin your groups with their invite links.
        </p>
      </div>
    </main>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
