import { describe, expect, it } from 'vitest';
import { BUILTIN_GAMES } from '../games/builtins';
import { parseShare } from '../games/parseShare';
import { allGames, gameBoard, groupGames, groupMembers, hasRecentPost, myGroups } from './selectors';
import { reducer } from './sampleStore';
import { sampleState } from './sampleData';
import type { AppState, Post } from './types';

const DAY = '2026-12-17';
const wordle = BUILTIN_GAMES.find((g) => g.id === 'wordle')!;
const mini = BUILTIN_GAMES.find((g) => g.id === 'nyt-mini')!;

function post(id: string, memberId: string, text: string, day = DAY): Post {
  const outcome = parseShare(text, undefined, new Date(2026, 11, 17));
  if (!outcome.ok) throw new Error(`fixture did not parse: ${text}`);
  return { id, memberId, day, postedAt: `${day}T12:00:00.000Z`, text: outcome.text, result: outcome.result };
}

function state(posts: Post[] = []): AppState {
  return {
    currentMemberId: 'me',
    members: [
      { id: 'a', name: 'Ann' },
      { id: 'me', name: 'Me' },
      { id: 'b', name: 'Bo' },
      { id: 'out', name: 'Outsider' },
    ],
    groups: [
      {
        id: 'g1',
        name: 'One',
        inviteCode: 'AAAA-AAAA-AAAA',
        memberIds: ['a', 'me', 'b'],
        gameIds: ['wordle', 'nyt-mini', 'missing-game'],
      },
      { id: 'g2', name: 'Two', inviteCode: 'BBBB-BBBB-BBBB', memberIds: ['me', 'out'], gameIds: ['wordle'] },
    ],
    customGames: [
      { id: 'custom-q', name: 'Quordle', direction: 'lower', matchText: 'Quordle #', scoreIndex: 1, puzzleIndex: 0 },
    ],
    addedGameIds: [],
    myGameIds: [],
    posts,
  };
}

describe('allGames / groupGames', () => {
  it('includes built-in and custom games', () => {
    const ids = allGames(state()).map((g) => g.id);
    expect(ids).toEqual([...BUILTIN_GAMES.map((g) => g.id), 'custom-q']);
  });

  it("keeps the group's order and skips unknown ids", () => {
    const s = state();
    expect(groupGames(s, s.groups[0]!).map((g) => g.id)).toEqual(['wordle', 'nyt-mini']);
  });
});

describe('groupMembers', () => {
  it('puts the current user first and keeps the rest in order', () => {
    const s = state();
    expect(groupMembers(s, s.groups[0]!).map((m) => m.id)).toEqual(['me', 'a', 'b']);
  });

  it('only lists members of that group', () => {
    const s = state();
    expect(groupMembers(s, s.groups[1]!).map((m) => m.id)).toEqual(['me', 'out']);
  });

  it('skips member ids that do not exist', () => {
    const s = state();
    const group = { ...s.groups[0]!, memberIds: ['a', 'ghost'] };
    expect(groupMembers(s, group).map((m) => m.id)).toEqual(['a']);
  });
});

describe('gameBoard', () => {
  const posts = [
    post('1', 'a', 'Wordle 2,007 4/6'),
    post('2', 'me', 'Wordle 2,007 3/6'),
    post('3', 'out', 'Wordle 2,007 1/6'), // not in g1
    post('4', 'b', 'Wordle 2,006 2/6', '2026-12-16'), // other day
    post('5', 'b', 'I solved the 12/17/2026 New York Times Mini Crossword in 0:40!'), // other game
  ];

  it('lists every member, ranking only those who played that game that day', () => {
    const s = state(posts);
    const board = gameBoard(s, s.groups[0]!, wordle, DAY);
    expect(board.map((e) => [e.member.id, e.post?.id, e.placement?.place])).toEqual([
      ['me', '2', 1],
      ['a', '1', 2],
      ['b', undefined, undefined],
    ]);
  });

  it('never includes posts from people outside the group', () => {
    const s = state(posts);
    const board = gameBoard(s, s.groups[0]!, wordle, DAY);
    expect(board.some((e) => e.post?.memberId === 'out')).toBe(false);
    // The outsider shows in the group they share with me.
    const other = gameBoard(s, s.groups[1]!, wordle, DAY);
    expect(other.find((e) => e.member.id === 'out')?.placement?.place).toBe(1);
  });

  it('ranks fails last', () => {
    const s = state([post('1', 'a', 'Wordle 2,007 X/6'), post('2', 'b', 'Wordle 2,007 6/6')]);
    const board = gameBoard(s, s.groups[0]!, wordle, DAY);
    expect(board.find((e) => e.member.id === 'b')?.placement).toEqual({ place: 1, tied: false, failed: false });
    expect(board.find((e) => e.member.id === 'a')?.placement).toEqual({ place: 2, tied: false, failed: true });
  });

  it('ranks by time for the Mini', () => {
    const s = state([
      post('1', 'a', 'I solved the 12/17/2026 New York Times Mini Crossword in 1:05!'),
      post('2', 'b', 'I solved the 12/17/2026 New York Times Mini Crossword in 0:59!'),
    ]);
    const board = gameBoard(s, s.groups[0]!, mini, DAY);
    expect(board.find((e) => e.member.id === 'b')?.placement?.place).toBe(1);
    expect(board.find((e) => e.member.id === 'a')?.placement?.place).toBe(2);
  });
});

describe('myGroups', () => {
  it('lists only groups the current user belongs to', () => {
    const s = state();
    s.groups.push({ id: 'g3', name: 'Three', inviteCode: 'CCCC-CCCC-CCCC', memberIds: ['a', 'b'], gameIds: [] });
    expect(myGroups(s).map((g) => g.id)).toEqual(['g1', 'g2']);
  });
});

describe('reducer', () => {
  it('adds a post without changing the old state', () => {
    const before = state();
    const p = post('new', 'me', 'Wordle 2,007 3/6');
    const after = reducer(before, { type: 'add-post', post: p });
    expect(after.posts).toEqual([p]);
    expect(before.posts).toEqual([]);
    expect(after).not.toBe(before);
  });

  it('sets a screenshot on just the matching post', () => {
    const before = state([post('1', 'me', 'Wordle 2,007 3/6'), post('2', 'a', 'Wordle 2,007 4/6')]);
    const after = reducer(before, { type: 'set-screenshot', postId: '1', screenshotUrl: 'blob:x' });
    expect(after.posts[0]?.screenshotUrl).toBe('blob:x');
    expect(after.posts[1]?.screenshotUrl).toBeUndefined();
    expect(before.posts[0]?.screenshotUrl).toBeUndefined();
  });

  it('ignores a screenshot for an unknown post', () => {
    const before = state([post('1', 'me', 'Wordle 2,007 3/6')]);
    const after = reducer(before, { type: 'set-screenshot', postId: 'nope', screenshotUrl: 'blob:x' });
    expect(after.posts).toEqual(before.posts);
  });
});

describe('sample data', () => {
  it('builds and every sample post parses', () => {
    const s = sampleState(DAY);
    expect(s.posts.length).toBeGreaterThan(0);
    expect(s.groups.filter((g) => g.memberIds.includes(s.currentMemberId)).length).toBeGreaterThanOrEqual(2);
  });

  it('has no member posting the same puzzle twice', () => {
    const s = sampleState(DAY);
    const keys = s.posts.map((p) => `${p.memberId}|${p.result.gameId}|${p.result.puzzleId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('hasRecentPost', () => {
  it('is false with no posts', () => {
    expect(hasRecentPost(state())).toBe(false);
  });

  it('is false when only other members have posted, even someone outside my groups', () => {
    expect(hasRecentPost(state([post('1', 'a', 'Wordle 2,007 4/6'), post('2', 'out', 'Wordle 2,007 1/6')]))).toBe(
      false,
    );
  });

  it('is true once one of the posts is mine, on any loaded day', () => {
    expect(
      hasRecentPost(state([post('1', 'a', 'Wordle 2,007 4/6'), post('2', 'me', 'Wordle 2,006 3/6', '2026-12-16')])),
    ).toBe(true);
  });

  it('follows the signed-in member, not whoever posted', () => {
    const s = state([post('1', 'a', 'Wordle 2,007 4/6')]);
    expect(hasRecentPost({ ...s, currentMemberId: 'a' })).toBe(true);
    expect(hasRecentPost({ ...s, currentMemberId: 'b' })).toBe(false);
  });
});
