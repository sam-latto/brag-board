import type { ReactNode } from 'react';
import { myGroups } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group } from '../data/types';
import { GroupSwitcher } from './GroupSwitcher';

/** The first letter of a member's name, shown on the profile button. */
const initial = (name: string) => name.slice(0, 1).toUpperCase();

/** What the header's buttons do, the same on a group's board and on My games. */
export interface BoardNav {
  onGroupChange: (groupId: string) => void;
  onOpenMyGames: () => void;
  onCreateOrJoin: () => void;
  /** Opens your profile, at a suggested game's card if given. */
  onOpenProfile: (focusGameId?: string) => void;
  onPost: () => void;
}

interface Props extends BoardNav {
  /** The group showing, or null on My games. */
  current: Group | null;
  /** The line under the name: a count, and what you can do here. */
  children: ReactNode;
}

/** The top of a group's board and of My games: posting, your profile, and the name that opens the menu. */
export function BoardHeader({
  current,
  onGroupChange,
  onOpenMyGames,
  onCreateOrJoin,
  onOpenProfile,
  onPost,
  children,
}: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  return (
    <header className="app-header">
      <div className="top">
        <span className="brand">Brag Board</span>
        <button type="button" className="post-top" aria-label="Post a score" onClick={onPost}>
          + Post
        </button>
        <button
          type="button"
          className="me"
          aria-label={`Your profile, ${me?.name ?? ''}`}
          onClick={() => onOpenProfile()}
        >
          {me && initial(me.name)}
        </button>
      </div>
      <GroupSwitcher
        groups={myGroups(state)}
        current={current}
        onSelect={onGroupChange}
        onSelectMyGames={onOpenMyGames}
        onCreateOrJoin={onCreateOrJoin}
      />
      <div className="group-meta">{children}</div>
    </header>
  );
}
