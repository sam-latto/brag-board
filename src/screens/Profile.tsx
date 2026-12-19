import { Chevron } from '../components/Icons';
import { groupGames, myGroups } from '../data/selectors';
import { useAppState } from '../data/store';
import { plural } from '../lib/plural';

interface Props {
  backLabel: string;
  onBack: () => void;
  onEditName: () => void;
  onOpenGroupSettings: (groupId: string) => void;
  onCreateOrJoin: () => void;
  /** iPhone only, when the Shortcut is available. */
  onShareMenu?: () => void;
  /** Whether this phone has made a posting key. */
  shareMenuSetUp?: boolean;
}

/** Your display name, your groups (each opens its settings), and posting. */
export function Profile({
  backLabel,
  onBack,
  onEditName,
  onOpenGroupSettings,
  onCreateOrJoin,
  onShareMenu,
  shareMenuSetUp = false,
}: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);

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
