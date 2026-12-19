import { useRef } from 'react';
import { Chevron } from './Icons';
import type { Group } from '../data/types';

interface Props {
  groups: Group[];
  current: Group;
  onSelect: (groupId: string) => void;
  /** Opens the current group's page: its people and the invite. */
  onOpenGroupPage: () => void;
  onCreateOrJoin: () => void;
}

export function GroupSwitcher({ groups, current, onSelect, onOpenGroupPage, onCreateOrJoin }: Props) {
  const details = useRef<HTMLDetailsElement>(null);

  function close() {
    if (details.current) details.current.open = false;
  }

  return (
    <details className="switcher" ref={details}>
      <summary aria-label={`Current group: ${current.name}. Switch group`}>
        {current.name} <Chevron dir="down" size={18} />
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
                // The current group opens its page: its people and the invite.
                if (group.id === current.id) onOpenGroupPage();
                else onSelect(group.id);
              }}
            >
              {group.name}
              <span className="sub">
                {group.memberIds.length} people{group.id === current.id && ', current'}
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
              onOpenGroupPage();
            }}
          >
            People and invite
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
