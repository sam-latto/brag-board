import { useRef } from 'react';
import { Chevron } from './Icons';
import type { Group } from '../data/types';
import { plural } from '../lib/plural';

interface Props {
  groups: Group[];
  current: Group;
  onSelect: (groupId: string) => void;
  onCreateOrJoin: () => void;
}

/** The group name, which opens a menu that only switches groups (or makes or joins one). */
export function GroupSwitcher({ groups, current, onSelect, onCreateOrJoin }: Props) {
  const details = useRef<HTMLDetailsElement>(null);

  function close() {
    if (details.current) details.current.open = false;
  }

  return (
    <details className="switcher" ref={details}>
      <summary aria-label={`Switch group. Showing ${current.name}`}>
        {current.name} <Chevron dir="down" size={18} />
      </summary>
      <ul className="menu">
        {groups.map((group) => {
          const isCurrent = group.id === current.id;
          return (
            <li key={group.id}>
              <button
                type="button"
                aria-current={isCurrent}
                onClick={() => {
                  close();
                  if (!isCurrent) onSelect(group.id);
                }}
              >
                {group.name}
                <span className="sub">
                  {isCurrent ? '✓ Showing now' : plural(group.memberIds.length, 'person', 'people')}
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            className="new"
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
