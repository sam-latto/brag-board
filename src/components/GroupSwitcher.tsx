import { useRef } from 'react';
import type { Group } from '../data/types';

interface Props {
  groups: Group[];
  current: Group;
  onSelect: (groupId: string) => void;
  onInvite: () => void;
  onCreateOrJoin: () => void;
}

export function GroupSwitcher({ groups, current, onSelect, onInvite, onCreateOrJoin }: Props) {
  const details = useRef<HTMLDetailsElement>(null);

  function close() {
    if (details.current) details.current.open = false;
  }

  return (
    <details className="switcher" ref={details}>
      <summary aria-label={`Current group: ${current.name}. Switch group`}>
        {current.name}{' '}
        <span className="chev" aria-hidden="true">
          ▾
        </span>{' '}
        <span className="count">{current.memberIds.length} people</span>
      </summary>
      <ul className="menu">
        {groups.map((group) => (
          <li key={group.id}>
            <button
              type="button"
              aria-current={group.id === current.id}
              onClick={() => {
                close();
                onSelect(group.id);
              }}
            >
              {group.name}
              <span className="sub">
                {group.memberIds.length} people{group.id === current.id && ' · current'}
              </span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            className="new"
            onClick={() => {
              close();
              onInvite();
            }}
          >
            Invite friends to {current.name}
          </button>
        </li>
        <li>
          <button
            type="button"
            className="action"
            onClick={() => {
              close();
              onCreateOrJoin();
            }}
          >
            + Create or join a group
          </button>
        </li>
      </ul>
    </details>
  );
}
