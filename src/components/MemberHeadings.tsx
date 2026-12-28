import { useAppState } from '../data/store';
import type { Member } from '../data/types';

/** A grid's column headings: everyone's name, with yours marked. */
export function MemberHeadings({ members }: { members: Member[] }) {
  const { currentMemberId } = useAppState();
  return members.map((m) => {
    const isMe = m.id === currentMemberId;
    return (
      <th key={m.id} scope="col" className={isMe ? 'you' : undefined}>
        {m.name}
        {isMe && ' (you)'}
      </th>
    );
  });
}
