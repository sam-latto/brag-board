// Made-up people and results so the app can be tried before it has a real
// backend. Everything here is replaced by Supabase later.
import { WORDLE_DAY_ZERO } from '../games/builtins';
import { parseShare } from '../games/parseShare';
import { addDays, fromDay, localDay } from '../lib/dates';
import type { AppState, Group, Member, Post } from './types';

/** The person you are in sample mode. */
export const SAMPLE_MEMBER_ID = 'maya';

const members: Member[] = [
  { id: 'maya', name: 'Maya' },
  { id: 'jonas', name: 'Jonas' },
  { id: 'priya', name: 'Priya' },
  { id: 'leo', name: 'Leo' },
  { id: 'ana', name: 'Ana' },
  { id: 'rosa', name: 'Rosa' },
  { id: 'tomas', name: 'Tomas' },
];

const ALL_GAMES = ['wordle', 'nyt-mini', 'krillion', 'closest2thepin', 'paintswirl', 'farflung', 'contexto'];

// Members joined a few days apart, in the order listed.
const joined = (memberIds: string[]) =>
  Object.fromEntries(memberIds.map((id, i) => [id, new Date(Date.now() - (30 - i * 3) * 86_400_000).toISOString()]));

const groups: Group[] = [
  {
    id: 'lunch-crew',
    name: 'Lunch Crew',
    inviteCode: '7KQ2-M9XD-4HPT',
    memberIds: ['maya', 'jonas', 'priya', 'leo', 'ana'],
    gameIds: ALL_GAMES,
    createdBy: 'maya',
    joinedAt: joined(['maya', 'jonas', 'priya', 'leo', 'ana']),
  },
  {
    id: 'family',
    name: 'Family',
    inviteCode: 'F4MV-2RTB-9KXQ',
    memberIds: ['maya', 'rosa', 'tomas'],
    gameIds: ['wordle', 'nyt-mini', 'contexto'],
    // Rosa started it, so here Maya sees the list without Remove.
    createdBy: 'rosa',
    joinedAt: joined(['rosa', 'maya', 'tomas']),
  },
  // Maya isn't in this one, so its code can be used to try joining.
  {
    id: 'book-club',
    name: 'Book Club',
    inviteCode: 'B00K-C1VB-2026',
    memberIds: ['rosa', 'jonas'],
    gameIds: ['wordle', 'contexto'],
    createdBy: 'rosa',
    joinedAt: joined(['rosa', 'jonas']),
  },
];

const usDate = (day: string) => {
  const d = fromDay(day);
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
};
const monthDay = (day: string) => fromDay(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const WORDLE_ROWS = ['⬜🟨⬜⬜⬜', '⬜🟩🟩⬜🟨', '🟨🟩⬜⬜⬜', '⬜🟩🟩🟩⬜', '⬜🟩🟩🟩⬜'];
const share = {
  wordle: (n: number, guesses: number | 'X', hard = false) => {
    const rows =
      guesses === 'X' ? [...WORDLE_ROWS, '⬜🟩🟩🟩⬜'] : [...WORDLE_ROWS.slice(0, guesses - 1), '🟩🟩🟩🟩🟩'];
    return `Wordle ${n.toLocaleString('en-US')} ${guesses}/6${hard ? '*' : ''}\n\n${rows.join('\n')}`;
  },
  mini: (day: string, time: string) => `I solved the ${usDate(day)} New York Times Mini Crossword in ${time}!`,
  krillion: (n: number, score: number) => `Krillion #${n} 🦐\n${score}\n\n🦑🐟🏮⬛🐟🐟🦑`,
  pin: (day: string, nfl: number, nba: number, mlb: number) =>
    `⛳ Closest To The Pin · ${monthDay(day)}\n🏈 NFL: ${nfl}\n🏀 NBA: ${nba}\n⚾ MLB: ${mlb}\nTotal: ${nfl + nba + mlb} / 300`,
  paint: (n: number, g: number, r: number, y: number) =>
    `PaintSwirl #${n} — ${g + r + y}/300\n🟩 ${g}   🟥 ${r}   🟨 ${y}\nhttps://paintswirl.com/`,
  farflung: (n: number, km: number) => `Farflung #${n} · ${km}/500 km\nElusive · Elusive · Uncommon · Rare · Rare`,
  contexto: (day: string, guesses: number | 'gave up') =>
    guesses === 'gave up'
      ? `I played contexto.me ${usDate(day)} but I gave up in 12 guesses.\n\n0\n3\n🟥 9`
      : `I played contexto.me ${usDate(day)} and got it in ${guesses} guesses.\n\n🟩🟩🟩🟩 ${Math.ceil(guesses * 0.7)}\n🟨 ${Math.floor(guesses * 0.3)}\n🟥 0`,
};

/** The Wordle puzzle number for a day. */
export function wordleNumber(day: string): number {
  return Math.round((fromDay(day).getTime() - fromDay(WORDLE_DAY_ZERO).getTime()) / 86_400_000);
}

type SamplePost = [memberId: string, minutesAfter7am: number, text: string, hasScreenshot?: boolean];

function samplePosts(day: string, offset: number): SamplePost[] {
  const w = wordleNumber(day);
  const n = offset;
  return [
    ['jonas', 42, share.wordle(w, 3), true],
    ['maya', 75, share.wordle(w, 4)],
    ['leo', 123, share.wordle(w, 4, true)],
    ['priya', 260, share.wordle(w, 'X'), true],
    ['rosa', 30, share.wordle(w, 5)],
    ['tomas', 90, share.wordle(w, 3)],
    ['maya', 80, share.mini(day, '0:34')],
    ['jonas', 50, share.mini(day, '1:12')],
    ['priya', 200, share.mini(day, '0:51')],
    ['ana', 15, share.mini(day, '0:29')],
    ['rosa', 35, share.mini(day, '0:48')],
    ['maya', 85, share.krillion(155 + n, 295)],
    ['jonas', 55, share.krillion(155 + n, 310)],
    ['priya', 205, share.krillion(155 + n, 295)],
    ['leo', 130, share.krillion(155 + n, 240)],
    ['ana', 20, share.krillion(155 + n, 180)],
    ['maya', 90, share.pin(day, 97, 89, 0)],
    ['jonas', 60, share.pin(day, 90, 72, 50)],
    ['leo', 135, share.pin(day, 64, 50, 40)],
    ['ana', 25, share.pin(day, 81, 70, 50)],
    ['jonas', 65, share.paint(21 + n, 50, 33, 60)],
    ['priya', 210, share.paint(21 + n, 80, 71, 70)],
    ['leo', 140, share.paint(21 + n, 70, 58, 70)],
    ['ana', 30, share.paint(21 + n, 71, 26, 70)],
    ['maya', 95, share.farflung(74 + n, 365)],
    ['jonas', 70, share.farflung(74 + n, 412)],
    ['priya', 215, share.farflung(74 + n, 290)],
    ['ana', 35, share.farflung(74 + n, 438)],
    ['maya', 100, share.contexto(day, 24)],
    ['jonas', 75, share.contexto(day, 'gave up')],
    ['priya', 220, share.contexto(day, 41)],
    ['leo', 145, share.contexto(day, 17)],
    ['tomas', 95, share.contexto(day, 30)],
  ];
}

/** Maya's scores on the days before, so My games has something to show. */
function earlierPosts(day: string, offset: number): SamplePost[] {
  const w = wordleNumber(day);
  const scores: Record<number, SamplePost[]> = {
    [-2]: [
      ['maya', 75, share.wordle(w, 3)],
      ['maya', 80, share.mini(day, '0:52')],
      ['maya', 95, share.farflung(74 + offset, 290)],
    ],
    [-3]: [
      ['maya', 75, share.wordle(w, 'X')],
      ['maya', 80, share.mini(day, '0:29')],
      ['maya', 100, share.contexto(day, 'gave up')],
    ],
    [-4]: [
      ['maya', 75, share.wordle(w, 5)],
      ['maya', 95, share.farflung(74 + offset, 412)],
      ['maya', 100, share.contexto(day, 58)],
    ],
  };
  return scores[offset] ?? [];
}

// A plain placeholder image, so the screenshot viewer has something to show.
const PLACEHOLDER_SCREENSHOT =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="390" height="780"><rect width="390" height="780" fill="#33475e"/>' +
      '<text x="195" y="390" fill="#e2ebf5" font-family="system-ui" font-size="22" text-anchor="middle">Sample screenshot</text></svg>',
  );

function buildPosts(today: string): Post[] {
  const posts: Post[] = [];
  for (const offset of [0, -1, -2, -3, -4]) {
    const day = addDays(today, offset);
    for (const [memberId, minutes, text, hasScreenshot] of offset >= -1
      ? samplePosts(day, offset)
      : earlierPosts(day, offset)) {
      const outcome = parseShare(text, undefined, fromDay(day));
      if (!outcome.ok) throw new Error(`Sample result did not parse: ${text}`);
      const postedAt = fromDay(day);
      postedAt.setHours(7, minutes);
      posts.push({
        id: `${day}-${memberId}-${outcome.result.gameId}`,
        memberId,
        day,
        postedAt: postedAt.toISOString(),
        text: outcome.text,
        result: outcome.result,
        screenshotUrl: hasScreenshot ? PLACEHOLDER_SCREENSHOT : undefined,
      });
    }
  }
  return posts;
}

export function sampleState(today: string = localDay()): AppState {
  const posts = buildPosts(today);
  const mine = posts.filter((p) => p.memberId === SAMPLE_MEMBER_ID);
  return {
    currentMemberId: SAMPLE_MEMBER_ID,
    members,
    groups,
    customGames: [],
    addedGameIds: [],
    myGameIds: [...new Set(mine.map((p) => p.result.gameId))],
    posts,
  };
}
