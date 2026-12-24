import { useRef } from 'react';
import { Chevron } from './Icons';
import type { Group } from '../data/types';
import { plural } from '../lib/plural';

interface Props {
  groups: Group[];
  /** The group showing, or null on My games. */
  current: Group | null;
  onSelect: (groupId: string) => void;
  onSelectMyGames: () => void;
  onCreateOrJoin: () => void;
}

/** The group's name (or My games), which opens a menu that only switches between them, or makes or joins a group. */
export function GroupSwitcher({ groups, current, onSelect, onSelectMyGames, onCreateOrJoin }: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const name = current?.name ?? 'My games';

  function close() {
    if (details.current) details.current.open = false;
  }

  return (
    <details className="switcher" ref={details}>
      <summary aria-label={`Switch group. Showing ${name}`}>
        {name} <Chevron dir="down" size={18} />
      </summary>
      <ul className="menu">
        {groups.map((group) => {
          const isCurrent = group.id === current?.id;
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
        <li className={groups.length > 0 ? 'own' : undefined}>
          <button
            type="button"
            aria-current={current === null}
            onClick={() => {
              close();
              if (current) onSelectMyGames();
            }}
          >
            My games
            <span className="sub">{current ? 'Just you' : '✓ Showing now'}</span>
          </button>
        </li>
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
