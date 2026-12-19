// Removing people from a group, in the sample store. Maya (the sample person)
// started Lunch Crew; Rosa started Family and Book Club.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { canRemovePeople, CANT_REMOVE_STARTER, checkRemoveMember, NOT_IN_GROUP, ONLY_STARTER } from './members';
import { sampleState } from './sampleData';
import { useSampleStore } from './sampleStore';
import { gameBoard, groupGames, groupMembers } from './selectors';
import type { AppState } from './types';

const CODE_FORMAT = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

function setup(initial: AppState = sampleState()) {
  const hook = renderHook(() => useSampleStore(initial));
  const state = () => hook.result.current.state!;
  const actions = () => hook.result.current.actions;
  const group = (id: string) => state().groups.find((g) => g.id === id)!;
  return { state, actions, group };
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  let out: T;
  await act(async () => {
    out = await fn();
  });
  return out!;
}

describe('canRemovePeople and checkRemoveMember', () => {
  const s = sampleState();
  const lunch = s.groups.find((g) => g.id === 'lunch-crew')!;
  const family = s.groups.find((g) => g.id === 'family')!;

  it('only the starter, while in the group, can remove people', () => {
    expect(canRemovePeople(lunch, 'maya')).toBe(true);
    expect(canRemovePeople(lunch, 'jonas')).toBe(false);
    expect(canRemovePeople(family, 'maya')).toBe(false);
    expect(canRemovePeople(family, 'rosa')).toBe(true);
    expect(canRemovePeople({ ...family, memberIds: family.memberIds.filter((id) => id !== 'rosa') }, 'rosa')).toBe(
      false,
    );
  });

  it('refuses removing yourself, someone not in the group, or in a group you didn’t start', () => {
    expect(checkRemoveMember(s, 'maya', 'lunch-crew', 'jonas')).toMatchObject({ ok: true });
    expect(checkRemoveMember(s, 'maya', 'lunch-crew', 'maya')).toEqual({ ok: false, error: CANT_REMOVE_STARTER });
    expect(checkRemoveMember(s, 'maya', 'lunch-crew', 'rosa')).toEqual({ ok: false, error: NOT_IN_GROUP });
    expect(checkRemoveMember(s, 'maya', 'family', 'tomas')).toEqual({ ok: false, error: ONLY_STARTER });
    expect(checkRemoveMember(s, 'maya', 'no-such-group', 'tomas')).toEqual({ ok: false, error: ONLY_STARTER });
  });
});

describe('removeMember (sample store)', () => {
  it('takes them out of the group and off its board, keeping the code', async () => {
    const { state, actions, group } = setup();
    const code = group('lunch-crew').inviteCode;
    expect(await run(() => actions().removeMember('lunch-crew', 'jonas', false))).toEqual({ ok: true });
    expect(group('lunch-crew').memberIds).not.toContain('jonas');
    expect(group('lunch-crew').inviteCode).toBe(code);
    expect(groupMembers(state(), group('lunch-crew')).map((m) => m.id)).not.toContain('jonas');
    for (const game of groupGames(state(), group('lunch-crew'))) {
      for (const day of new Set(state().posts.map((p) => p.day))) {
        expect(gameBoard(state(), group('lunch-crew'), game, day).map((e) => e.member.id)).not.toContain('jonas');
      }
    }
    // Their posts are theirs: still in the store, and still in Book Club.
    expect(state().posts.some((p) => p.memberId === 'jonas')).toBe(true);
    expect(group('book-club').memberIds).toContain('jonas');
  });

  it('with a new invite code, the code changes and the old one stops working', async () => {
    const { actions, group } = setup();
    const old = group('lunch-crew').inviteCode;
    await run(() => actions().removeMember('lunch-crew', 'jonas', true));
    const fresh = group('lunch-crew').inviteCode;
    expect(fresh).not.toBe(old);
    expect(fresh).toMatch(CODE_FORMAT);
    expect(await run(() => actions().previewGroup(old))).toEqual({ ok: true, preview: null });
    const preview = await run(() => actions().previewGroup(fresh));
    expect(preview.ok && preview.preview?.groupId).toBe('lunch-crew');
  });

  it('refuses when I didn’t start the group, and changes nothing', async () => {
    const { actions, group } = setup();
    expect(await run(() => actions().removeMember('family', 'tomas', true))).toEqual({
      ok: false,
      error: ONLY_STARTER,
    });
    expect(group('family').memberIds).toContain('tomas');
    expect(group('family').inviteCode).toBe('F4MV-2RTB-9KXQ');
  });

  it('refuses removing the starter (me)', async () => {
    const { actions, group } = setup();
    expect(await run(() => actions().removeMember('lunch-crew', 'maya', false))).toEqual({
      ok: false,
      error: CANT_REMOVE_STARTER,
    });
    expect(group('lunch-crew').memberIds).toContain('maya');
  });

  it('refuses once I’ve left the group I started', async () => {
    const { actions, group } = setup();
    await run(() => actions().leaveGroup('lunch-crew'));
    expect(await run(() => actions().removeMember('lunch-crew', 'jonas', false))).toEqual({
      ok: false,
      error: ONLY_STARTER,
    });
    expect(group('lunch-crew').memberIds).toContain('jonas');
  });
});

describe('removed list and let back in (sample store)', () => {
  it('lists removed people newest first, with their names', async () => {
    const { actions } = setup();
    await run(() => actions().removeMember('lunch-crew', 'jonas', false));
    await run(() => actions().removeMember('lunch-crew', 'priya', false));
    const listed = await run(() => actions().getRemovedMembers('lunch-crew'));
    expect(listed.ok && listed.removed.map((r) => [r.memberId, r.name])).toEqual([
      ['priya', 'Priya'],
      ['jonas', 'Jonas'],
    ]);
  });

  it('let back in takes them off the removed list without adding them back', async () => {
    const { actions, group } = setup();
    await run(() => actions().removeMember('lunch-crew', 'jonas', false));
    expect(await run(() => actions().letBackIn('lunch-crew', 'jonas'))).toEqual({ ok: true });
    const listed = await run(() => actions().getRemovedMembers('lunch-crew'));
    expect(listed).toEqual({ ok: true, removed: [] });
    expect(group('lunch-crew').memberIds).not.toContain('jonas');
  });

  it('only the starter can see who was removed or let them back in', async () => {
    const { actions } = setup();
    expect(await run(() => actions().getRemovedMembers('family'))).toEqual({ ok: false, error: ONLY_STARTER });
    expect(await run(() => actions().letBackIn('family', 'tomas'))).toEqual({ ok: false, error: ONLY_STARTER });
  });
});
