import { useCallback, useEffect, useRef, useState } from 'react';
import { fromDay, localDay } from '../lib/dates';
import { canRemovePeople, lastPostedDay } from '../data/members';
import { useAppState, useStoreActions, type RemovedMember } from '../data/store';
import type { Group, Member } from '../data/types';

interface Props {
  group: Group;
}

/** "Nov 30". */
const monthDay = (date: Date) => date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** "Joined Nov 30. Last posted Dec 9.", so people with the same name can be told apart. */
function aboutLine(joinedAt: string | undefined, lastPosted: string | undefined): string {
  const joined = joinedAt ? `Joined ${monthDay(new Date(joinedAt))}.` : '';
  const posted = !lastPosted
    ? 'No recent scores.'
    : lastPosted === localDay()
      ? 'Posted today.'
      : `Last posted ${monthDay(fromDay(lastPosted))}.`;
  return [joined, posted].filter(Boolean).join(' ');
}

/**
 * Everyone in the group, in order of joining. The person who started it can
 * remove people (after a confirm sheet) and let removed people back in.
 */
export function PeopleList({ group }: Props) {
  const state = useAppState();
  const { getRemovedMembers, letBackIn } = useStoreActions();
  const me = state.currentMemberId;
  const canRemove = canRemovePeople(group, me);
  const starterInGroup = group.createdBy !== undefined && group.memberIds.includes(group.createdBy);
  const starterName = state.members.find((m) => m.id === group.createdBy)?.name;
  const joinedAt = (id: string) => group.joinedAt?.[id] ?? '';
  // In order of joining, whatever order memberIds is in (the sample data's isn't).
  const people = [...group.memberIds]
    .sort((a, b) => joinedAt(a).localeCompare(joinedAt(b)))
    .flatMap((id) => state.members.find((m) => m.id === id) ?? []);
  const about = (id: string) =>
    id === group.createdBy ? 'Started the group' : aboutLine(joinedAt(id), lastPostedDay(state, id));

  const [removing, setRemoving] = useState<{ person: Member; about: string } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [letBackInError, setLetBackInError] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovedMember[]>([]);

  // Only the starter can see who was removed; for anyone else the list stays empty.
  const loadRemoved = useCallback(
    () =>
      canRemove
        ? getRemovedMembers(group.id).then((loaded) => {
            if (loaded.ok) setRemoved(loaded.removed);
          })
        : Promise.resolve(),
    [canRemove, getRemovedMembers, group.id],
  );

  // When the page opens, and again after each change made here (below).
  useEffect(() => {
    void loadRemoved();
  }, [loadRemoved]);

  async function onLetBackIn(person: RemovedMember) {
    const saved = await letBackIn(group.id, person.memberId);
    if (!saved.ok) {
      setLetBackInError(saved.error);
      return;
    }
    setLetBackInError(null);
    setStatus(`${person.name} can join again with the invite link.`);
    await loadRemoved();
  }

  return (
    <>
      {status && (
        <p className="people-status" role="status">
          {status}
        </p>
      )}
      <h2 className="section-label">
        People <small>{`${people.length} in ${group.name}`}</small>
      </h2>
      <ul className="list">
        {people.map((person) => {
          const line = about(person.id);
          return (
            <li key={person.id}>
              <span className="name">
                {person.name}
                {person.id === me && ' (you)'}
                <small>{line}</small>
              </span>
              {canRemove && person.id !== me && (
                <button
                  type="button"
                  className="textbtn"
                  aria-label={`Remove ${person.name}. ${line}`}
                  onClick={() => {
                    setStatus(null);
                    setLetBackInError(null);
                    setRemoving({ person, about: line });
                  }}
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {/* If the starter has left, nobody can remove people, so there's nothing to say. */}
      {!canRemove && starterInGroup && starterName && (
        <p className="hint">{`Only ${starterName}, who started ${group.name}, can remove people.`}</p>
      )}

      {canRemove && removed.length > 0 && (
        <>
          <h2 className="section-label">Removed</h2>
          <ul className="list">
            {removed.map((person) => (
              <li key={person.memberId} className="gone">
                <span className="name">
                  {person.name}
                  <small>{`Removed ${monthDay(new Date(person.removedAt))}.`}</small>
                </span>
                <button
                  type="button"
                  className="textbtn"
                  aria-label={`Let ${person.name} back in`}
                  onClick={() => onLetBackIn(person)}
                >
                  Let back in
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">Letting someone back in doesn’t add them. They can join again with the invite link.</p>
          {letBackInError && (
            <p className="error" role="alert">
              {letBackInError}
            </p>
          )}
        </>
      )}

      {removing && (
        <RemoveSheet
          group={group}
          person={removing.person}
          about={removing.about}
          onClose={() => setRemoving(null)}
          onRemoved={() => {
            setStatus(`${removing.person.name} was removed. Their scores no longer show in ${group.name}.`);
            void loadRemoved();
          }}
        />
      )}
    </>
  );
}

interface SheetProps {
  group: Group;
  person: Member;
  /** "Joined Nov 30. Last posted Dec 9." */
  about: string;
  onClose: () => void;
  onRemoved: () => void;
}

/** Confirms removing someone: says who exactly, and what will happen. */
function RemoveSheet({ group, person, about, onClose, onRemoved }: SheetProps) {
  const { removeMember } = useStoreActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const [newInviteCode, setNewInviteCode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function remove() {
    setSaving(true);
    const saved = await removeMember(group.id, person.id, newInviteCode);
    setSaving(false);
    if (!saved.ok) {
      setError(saved.error);
      return;
    }
    onRemoved();
    dialog.current?.close();
  }

  return (
    <dialog ref={dialog} className="sheet remove-sheet" aria-labelledby="remove-title" onClose={onClose}>
      <h2 id="remove-title">Remove {person.name}?</h2>
      <p className="who">{`The ${person.name} in ${group.name}. ${about}`}</p>
      <ul>
        <li>
          {person.name} stops seeing {group.name}.
        </li>
        <li>
          {person.name}’s scores leave {group.name}’s board, today and on past days. Their other groups aren’t affected.
        </li>
        <li>{person.name} can’t rejoin with the invite link unless you let them back in.</li>
      </ul>
      <label className="tick">
        <input type="checkbox" checked={newInviteCode} onChange={(e) => setNewInviteCode(e.target.checked)} />
        <span>
          <b>Also make a new invite link</b>
          <span>
            The old link and code stop working for anyone who hasn’t joined yet. Everyone in the group stays in.
          </span>
        </span>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="danger-btn" disabled={saving} onClick={remove}>
        {saving ? 'Removing…' : `Remove ${person.name}`}
      </button>
      <button type="button" className="secondary" disabled={saving} onClick={() => dialog.current?.close()}>
        Keep {person.name}
      </button>
    </dialog>
  );
}
