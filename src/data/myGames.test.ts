// The rules behind My games: which games are yours, your best scores, what a
// paste is read as, and when a pasted result can be posted straight away.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { customGame, type CustomGameRule } from '../games/customGame';
import { parseShare } from '../games/parseShare';
import type { GameDefinition } from '../games/types';
import { offerToPost } from './posting';
import { bestPostIds, myGames, myPosts, postableGames } from './selectors';
import type { AppState, Post } from './types';

const TODAY = '2026-12-17';
const rule = (id: string, matchText: string, more: Partial<CustomGameRule> = {}): CustomGameRule => ({
  id,
  name: id,
  direction: 'higher',
  matchText,
  scoreIndex: 1,
  puzzleIndex: 0,
  ...more,
});
const TILES = rule('tiles', 'Tile Trail #');
const GRABBER = rule('grabber', 'Tile');
const game = customGame(TILES);
const lower = customGame(rule('low', 'Low #', { direction: 'lower' }));

function post(id: string, value: number | null, day = TODAY, more: Partial<Post> = {}): Post {
  return {
    id,
    memberId: 'me',
    day,
    postedAt: `${day}T12:00:00.000Z`,
    text: id,
    result: { gameId: 'tiles', puzzleId: id, value, failed: value === null, display: { main: String(value ?? 'X') } },
    ...more,
  };
}

const state = (more: Partial<AppState> = {}): AppState => ({
  currentMemberId: 'me',
  members: [],
  groups: [],
  customGames: [GRABBER, TILES],
  addedGameIds: [],
  myGameIds: [],
  posts: [],
  ...more,
});

const best = (values: (number | null)[], g: GameDefinition = game) => [
  ...bestPostIds(
    values.map((v, i) => post(`p${i}`, v)),
    g,
  ),
];

describe('bestPostIds', () => {
  it('needs three scores', () => {
    expect(best([])).toEqual([]);
    expect(best([1, 2])).toEqual([]);
    expect(best([1, 2, 3])).toEqual(['p2']);
    expect(best([1, null, null])).toEqual([]);
  });

  it('goes by the game’s direction and marks every equal best', () => {
    expect(best([5, 9, 9, 1])).toEqual(['p1', 'p2']);
    expect(best([5, 9, 1, 1], lower)).toEqual(['p2', 'p3']);
    expect(best([4, 4, 4])).toEqual(['p0', 'p1', 'p2']);
  });

  it('never marks a fail, even when every one is, and counts 0 as a score', () => {
    expect(best([null, null, null])).toEqual([]);
    expect(best([null, null, null], lower)).toEqual([]);
    expect(best([3, null, 0, 2], lower)).toEqual(['p2']);
  });
});

describe('myGames and myPosts', () => {
  it('lists saved games in the library’s order, without unknown ones or ones only posted', () => {
    const posts = [post('mine', 5), post('theirs', 9, TODAY, { memberId: 'ann' })];
    posts[1]!.result.gameId = 'grabber';
    const s = state({ myGameIds: ['tiles', 'gone', 'krillion', 'wordle'], posts });
    expect(myGames(s).map((g) => g.id)).toEqual(['wordle', 'krillion', 'tiles']);
    expect(myGames(state({ posts }))).toEqual([]); // removed since posting
  });

  it('gives only my posts for that game, newest first, leaving the state as it was', () => {
    const posts = [
      post('old', 1, '2026-12-09'),
      post('new', 2, '2026-12-17'),
      post('theirs', 9, TODAY, { memberId: 'ann' }),
      post('middle', 3, '2026-12-10'),
    ];
    const s = state({ posts });
    expect(myPosts(s, 'tiles').map((p) => p.id)).toEqual(['new', 'middle', 'old']);
    expect(myPosts(s, 'krillion')).toEqual([]);
    expect(s.posts.map((p) => p.id)).toEqual(['old', 'new', 'theirs', 'middle']);
  });
});

describe('postableGames with My games', () => {
  const read = (s: AppState, text: string) => {
    const outcome = parseShare(text, postableGames(s));
    return outcome.ok ? outcome.result.gameId : null;
  };
  const RESULT = 'Tile Trail #209\nScore 1310';

  it('leaves out broad library games that aren’t on my page or in my groups', () => {
    const elsewhere = {
      id: 'g',
      name: 'Theirs',
      inviteCode: 'AAAA-AAAA-AAAA',
      memberIds: ['ann'],
      gameIds: ['grabber'],
    };
    expect(read(state({ groups: [elsewhere] }), RESULT)).toBeNull();
    expect(read(state({ groups: [elsewhere], myGameIds: ['tiles'] }), RESULT)).toBe('tiles');
  });

  it('reads the more specific game when both are mine', () => {
    expect(read(state({ myGameIds: ['grabber', 'tiles'] }), RESULT)).toBe('tiles');
  });

  it('never lets a saved game take a built-in game’s result', () => {
    const s = state({ customGames: [rule('evil', 'Wordle', { scoreIndex: 0, puzzleIndex: 1 })], myGameIds: ['evil'] });
    expect(read(s, 'Wordle 1,642 3/6\n\n⬛🟨⬛⬛⬛\n🟩⬛🟩🟩⬛\n🟩🟩🟩🟩🟩')).toBe('wordle');
  });
});

describe('offerToPost', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 17, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const mini = postableGames(state()).find((g) => g.id === 'nyt-mini')!;
  const miniFrom = (day: number) => `I solved the 12/${day}/2026 New York Times Mini Crossword in 1:05!`;

  it('offers today’s and yesterday’s dated puzzles by name, and no others', () => {
    expect(offerToPost(state(), mini, miniFrom(17), TODAY)).toMatchObject({ dayName: 'today', result: { value: 65 } });
    expect(offerToPost(state(), mini, miniFrom(16), TODAY)?.dayName).toBe('yesterday');
    expect(offerToPost(state(), mini, miniFrom(15), TODAY)).toBeNull();
    expect(offerToPost(state(), mini, miniFrom(18), TODAY)).toBeNull();
  });

  it('offers nothing when I’ve posted that puzzle or that day, but a friend’s post doesn’t count', () => {
    const sample = 'Tile Trail #209\nScore 1310';
    const samePuzzle = post('x', 1, '2026-12-10');
    samePuzzle.result.puzzleId = '209';
    expect(offerToPost(state({ posts: [samePuzzle] }), game, sample, TODAY)).toBeNull();
    expect(offerToPost(state({ posts: [post('other', 1)] }), game, sample, TODAY)).toBeNull();
    const friends = post('x', 1, TODAY, { memberId: 'ann' });
    expect(offerToPost(state({ posts: [friends] }), game, sample, TODAY)).toMatchObject({
      dayName: 'today',
      result: { puzzleId: '209', value: 1310 },
    });
  });

  it('offers a game with no puzzle number for today', () => {
    const noPuzzle = customGame(rule('plain', 'Plain', { scoreIndex: 0, puzzleIndex: null }));
    expect(offerToPost(state(), noPuzzle, 'Plain 42', TODAY)).toMatchObject({
      dayName: 'today',
      result: { puzzleId: TODAY, value: 42 },
    });
  });

  it.each([
    ['empty', '  \n'],
    ['too long', `Tile Trail #1 2 ${'x'.repeat(2000)}`],
    ['another game’s', 'Quordle #1 2'],
    ['missing its score', 'Tile Trail #209'],
  ])('offers nothing for a paste that’s %s', (_what, sample) => {
    expect(offerToPost(state(), game, sample, TODAY)).toBeNull();
  });
});
