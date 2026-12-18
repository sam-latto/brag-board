import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { myGroups } from './selectors';
import { sampleState } from './sampleData';
import { useSampleStore } from './sampleStore';
import type { AppState } from './types';

const CODE_FORMAT = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/** A new person: signed in, no display name yet, in no groups. */
function newcomer(): AppState {
  return { ...sampleState(), currentMemberId: 'newbie' };
}

function setup(initial: AppState = sampleState()) {
  const hook = renderHook(() => useSampleStore(initial));
  const state = () => hook.result.current.state!;
  const actions = () => hook.result.current.actions;
  return { state, actions };
}

describe('setDisplayName', () => {
  it('adds a first-time person to the members, trimmed', async () => {
    const { state, actions } = setup(newcomer());
    expect(state().members.find((m) => m.id === 'newbie')).toBeUndefined();
    let saved;
    await act(async () => {
      saved = await actions().setDisplayName('  Newbie  ');
    });
    expect(saved).toEqual({ ok: true });
    expect(state().members.find((m) => m.id === 'newbie')).toEqual({ id: 'newbie', name: 'Newbie' });
  });

  it('renames an existing person without adding a second entry', async () => {
    const { state, actions } = setup();
    await act(async () => {
      await actions().setDisplayName('Maya B');
    });
    expect(state().members.filter((m) => m.id === 'maya')).toEqual([{ id: 'maya', name: 'Maya B' }]);
    expect(state().members).toHaveLength(sampleState().members.length);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '    '],
    ['only whitespace', '\t\n '],
    ['21 characters', 'x'.repeat(21)],
    ['very long', 'x'.repeat(10_000)],
  ])('refuses a name that is %s', async (_label, name) => {
    const { state, actions } = setup();
    let saved;
    await act(async () => {
      saved = await actions().setDisplayName(name);
    });
    expect(saved).toEqual({ ok: false, error: 'Use 1 to 20 characters.' });
    expect(state().members.find((m) => m.id === 'maya')?.name).toBe('Maya');
  });

  it('accepts exactly 20 characters, and counts after trimming', async () => {
    const { state, actions } = setup();
    let saved;
    await act(async () => {
      saved = await actions().setDisplayName(`   ${'y'.repeat(20)}   `);
    });
    expect(saved).toEqual({ ok: true });
    expect(state().members.find((m) => m.id === 'maya')?.name).toBe('y'.repeat(20));
  });

  it('stores markup as plain text, unchanged', async () => {
    const { state, actions } = setup();
    await act(async () => {
      await actions().setDisplayName('<b>Maya</b>');
    });
    expect(state().members.find((m) => m.id === 'maya')?.name).toBe('<b>Maya</b>');
  });
});

describe('createGroup', () => {
  it('makes me the only member, with a fresh invite code and the games I picked', async () => {
    const { state, actions } = setup();
    let created: Awaited<ReturnType<ReturnType<typeof actions>['createGroup']>> | undefined;
    await act(async () => {
      created = await actions().createGroup('  Roommates  ', ['nyt-mini', 'wordle']);
    });
    expect(created?.ok).toBe(true);
    const id = created?.ok ? created.groupId : '';
    const group = state().groups.find((g) => g.id === id)!;
    expect(group).toMatchObject({ name: 'Roommates', memberIds: ['maya'], gameIds: ['nyt-mini', 'wordle'] });
    expect(group.inviteCode).toMatch(CODE_FORMAT);
    const otherCodes = state()
      .groups.filter((g) => g.id !== id)
      .map((g) => g.inviteCode);
    expect(otherCodes).not.toContain(group.inviteCode);
    expect(myGroups(state()).map((g) => g.id)).toContain(id);
  });

  it('drops game ids that aren’t in the library', async () => {
    const { state, actions } = setup();
    let groupId = '';
    await act(async () => {
      const created = await actions().createGroup('X', ['wordle', 'not-a-game', '<script>']);
      if (created.ok) groupId = created.groupId;
    });
    expect(state().groups.find((g) => g.id === groupId)?.gameIds).toEqual(['wordle']);
  });

  it('allows a group with no games', async () => {
    const { actions } = setup();
    let ok = false;
    await act(async () => {
      ok = (await actions().createGroup('Empty', [])).ok;
    });
    expect(ok).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['31 characters', 'g'.repeat(31)],
  ])('refuses a name that is %s', async (_label, name) => {
    const { state, actions } = setup();
    const before = state().groups.length;
    let created;
    await act(async () => {
      created = await actions().createGroup(name, ['wordle']);
    });
    expect(created).toEqual({ ok: false, error: 'Use 1 to 30 characters.' });
    expect(state().groups).toHaveLength(before);
  });

  it('accepts exactly 30 characters', async () => {
    const { actions } = setup();
    let ok = false;
    await act(async () => {
      ok = (await actions().createGroup('g'.repeat(30), [])).ok;
    });
    expect(ok).toBe(true);
  });
});

describe('previewGroup and joinGroup', () => {
  // Maya isn't in Book Club; its code is B00K-C1VB-2026.
  it('previews a group from its code, typed loosely, without joining', async () => {
    const { state, actions } = setup();
    let found;
    await act(async () => {
      found = await actions().previewGroup('book club 2026');
    });
    expect(found).toEqual({ ok: true, preview: { groupId: 'book-club', name: 'Book Club', memberCount: 2 } });
    expect(myGroups(state()).map((g) => g.id)).not.toContain('book-club');
  });

  it('previews from a whole invite link', async () => {
    const { actions } = setup();
    let found;
    await act(async () => {
      found = await actions().previewGroup('https://bragboard.app/?join=B00K-C1VB-2026');
    });
    expect(found).toMatchObject({ ok: true, preview: { groupId: 'book-club' } });
  });

  it.each(['ZZZZ-ZZZZ-ZZZZ', 'hello', '', '<img src=x onerror=alert(1)>'])(
    'a wrong code %j previews nothing and joins nothing',
    async (code) => {
      const { state, actions } = setup();
      const before = JSON.stringify(state().groups);
      let found, joined;
      await act(async () => {
        found = await actions().previewGroup(code);
        joined = await actions().joinGroup(code);
      });
      expect(found).toEqual({ ok: true, preview: null });
      expect(joined).toEqual({ ok: false, error: 'That code doesn’t match a group. Check it and try again.' });
      expect(JSON.stringify(state().groups)).toBe(before);
    },
  );

  it('joins with the right code, and I appear in the group', async () => {
    const { state, actions } = setup();
    let joined;
    await act(async () => {
      joined = await actions().joinGroup('b00k-c1vb-2026');
    });
    expect(joined).toEqual({ ok: true, groupId: 'book-club' });
    expect(state().groups.find((g) => g.id === 'book-club')?.memberIds).toEqual(['rosa', 'jonas', 'maya']);
    expect(myGroups(state()).map((g) => g.id)).toEqual(['lunch-crew', 'family', 'book-club']);
  });

  it('joining a group I’m already in doesn’t add me twice', async () => {
    const { state, actions } = setup();
    await act(async () => {
      await actions().joinGroup('7KQ2-M9XD-4HPT');
    });
    expect(
      state()
        .groups.find((g) => g.id === 'lunch-crew')
        ?.memberIds.filter((id) => id === 'maya'),
    ).toHaveLength(1);
  });

  it('joining one group doesn’t change any other', async () => {
    const { state, actions } = setup();
    const others = () => JSON.stringify(state().groups.filter((g) => g.id !== 'book-club'));
    const before = others();
    await act(async () => {
      await actions().joinGroup('B00K-C1VB-2026');
    });
    expect(others()).toBe(before);
  });
});

describe('leaveGroup', () => {
  it('removes only me, only from that group', async () => {
    const { state, actions } = setup();
    let left;
    await act(async () => {
      left = await actions().leaveGroup('family');
    });
    expect(left).toEqual({ ok: true });
    expect(state().groups.find((g) => g.id === 'family')?.memberIds).toEqual(['rosa', 'tomas']);
    expect(state().groups.find((g) => g.id === 'lunch-crew')?.memberIds).toContain('maya');
    expect(myGroups(state()).map((g) => g.id)).toEqual(['lunch-crew']);
  });

  it('keeps my posts (they still show in my other groups)', async () => {
    const { state, actions } = setup();
    const mine = state().posts.filter((p) => p.memberId === 'maya').length;
    await act(async () => {
      await actions().leaveGroup('family');
    });
    expect(state().posts.filter((p) => p.memberId === 'maya')).toHaveLength(mine);
  });

  it('I can join again afterwards with the code', async () => {
    const { state, actions } = setup();
    await act(async () => {
      await actions().leaveGroup('family');
    });
    await act(async () => {
      await actions().joinGroup('F4MV-2RTB-9KXQ');
    });
    expect(myGroups(state()).map((g) => g.id)).toContain('family');
  });

  it('leaving a group I’m not in changes nothing', async () => {
    const { state, actions } = setup();
    const before = JSON.stringify(state().groups);
    await act(async () => {
      await actions().leaveGroup('book-club');
    });
    expect(JSON.stringify(state().groups)).toBe(before);
  });
});
