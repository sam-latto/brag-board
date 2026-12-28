import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { ShareApp } from '../components/ShareApp';
import { SuggestedGames } from '../components/SuggestedGames';
import { groupGames, myGroups } from '../data/selectors';
import { useAppState } from '../data/store';
import type { PostingKeyInfo } from '../data/types';
import { boardSuggestionsOn, setBoardSuggestionsOn } from '../lib/boardSuggestion';
import { plural } from '../lib/plural';
import { shareMenuStatus, usedWhen } from '../lib/shareMenu';

interface Props {
  backLabel: string;
  onBack: () => void;
  onEditName: () => void;
  onOpenGroupSettings: (groupId: string) => void;
  onCreateOrJoin: () => void;
  /** iPhone only, when the Shortcut is available. */
  onShareMenu?: () => void;
  /** Scroll to this suggested game (from the board's card). */
  focusGameId?: string;
}

/** Your display name, your groups (each opens its settings), suggested games, and posting. */
export function Profile({
  backLabel,
  onBack,
  onEditName,
  onOpenGroupSettings,
  onCreateOrJoin,
  onShareMenu,
  focusGameId,
}: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  const [ideasOn, setIdeasOn] = useState(() => boardSuggestionsOn(state.currentMemberId));
  const toggleIdeas = () => {
    setBoardSuggestionsOn(state.currentMemberId, !ideasOn);
    setIdeasOn(!ideasOn);
  };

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

        <h2 className="section-label" id="my-groups">
          My groups
        </h2>
        <ul className="list" aria-labelledby="my-groups">
          {myGroups(state).map((group) => (
            <li key={group.id}>
              <button
                type="button"
                className="settings-row"
                aria-label={`${group.name} group settings`}
                onClick={() => onOpenGroupSettings(group.id)}
              >
                <span className="name">
                  {group.name}
                  <small>
                    {plural(group.memberIds.length, 'person', 'people')},{' '}
                    {plural(groupGames(state, group).length, 'game')}
                  </small>
                </span>
                <span className="go">
                  Group settings <Chevron dir="right" size={14} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="textbtn" onClick={onCreateOrJoin}>
          + Create or join a group
        </button>

        <SuggestedGames focusGameId={focusGameId} />

        {onShareMenu && (
          <>
            <h2 className="section-label">Posting</h2>
            <ul className="list">
              <li>
                <button type="button" className="settings-row" onClick={onShareMenu}>
                  <span className="name">
                    Post from the Share menu
                    <small>{shareMenuProgress(state.postingKey)}</small>
                  </span>
                  <Chevron dir="right" />
                </button>
              </li>
            </ul>
          </>
        )}

        <ShareApp />

        <h2 className="section-label">Account</h2>
        <p className="hint">
          Your account is saved on this phone, with no email or password. If you get a new phone or delete the app,
          you’ll start a new account and can rejoin your groups with their invite links.
        </p>

        <div className="switch-row">
          <span id="ideas-switch">Show game ideas on the board</span>
          <button
            type="button"
            role="switch"
            className="switch"
            aria-checked={ideasOn}
            aria-labelledby="ideas-switch"
            onClick={toggleIdeas}
          >
            <span className="switch-word">{ideasOn ? 'On' : 'Off'}</span>
            <span className="switch-track" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}

/** How far they've got with "Post from the Share menu". If that isn't known, it claims nothing. */
function shareMenuProgress(key: PostingKeyInfo | null | undefined): string {
  switch (shareMenuStatus(key)) {
    case 'connected':
      return key?.lastUsedAt ? `Connected. Last used ${usedWhen(key.lastUsedAt)}.` : 'Connected.';
    case 'unfinished':
      return 'Not connected yet. Finish setting up.';
    case 'not-started':
      return 'Not set up. Skip the copy and paste.';
    case 'unknown':
      return 'Skip the copy and paste.';
  }
}
