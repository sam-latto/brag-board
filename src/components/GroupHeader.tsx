import type { Group } from '../data/types';
import { plural } from '../lib/plural';
import { BoardHeader, type BoardNav } from './BoardHeader';
import { GearIcon } from './Icons';

interface Props extends BoardNav {
  group: Group;
  onOpenGroupSettings: () => void;
}

/** The top of a group's board and of its history. */
export function GroupHeader({ group, onOpenGroupSettings, ...nav }: Props) {
  return (
    <BoardHeader current={group} {...nav}>
      <span className="count">{plural(group.memberIds.length, 'person', 'people')}</span>
      <button type="button" className="group-settings" onClick={onOpenGroupSettings}>
        <GearIcon />
        Group settings
      </button>
    </BoardHeader>
  );
}
