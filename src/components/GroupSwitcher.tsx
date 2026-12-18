import { useRef } from 'react';
import type { Group } from '../data/types';

interface Props {
  groups: Group[];
  current: Group;
  onSelect: (groupId: string) => void;
}

export function GroupSwitcher({ groups, current, onSelect }: Props) {
  const details = useRef<HTMLDetailsElement>(null);

  function choose(groupId: string) {
    onSelect(groupId);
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
            <button type="button" aria-current={group.id === current.id} onClick={() => choose(group.id)}>
              {group.name}
              <span className="sub">
                {group.memberIds.length} people{group.id === current.id && ' · current'}
              </span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="new" disabled>
            + Create or join a group <span className="sub">coming soon</span>
          </button>
        </li>
      </ul>
    </details>
  );
}
