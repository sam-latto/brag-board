import { useCallback, useState } from 'react';
import { ChangeLink, PlayOrAddLink } from '../components/GameLink';
import { Chevron } from '../components/Icons';
import { DayBar } from '../components/DayBar';
import { GameTabs } from '../components/GameTabs';
import { LoadFailed } from '../components/LoadFailed';
import { PostBody } from '../components/PostBody';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { Toast, type ToastMessage } from '../components/Toast';
import { gameBoard, groupGames, type BoardEntry } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { Group, Post } from '../data/types';
import { useLoaded } from '../data/useLoaded';
import { HISTORY_DAYS } from '../data/validation';
import { addDays, timeOfDay } from '../lib/dates';
import type { Placement } from '../ranking/rank';

type PostedEntry = BoardEntry & { post: Post; placement: Placement };
const hasPosted = (e: BoardEntry): e is PostedEntry => e.post !== undefined && e.placement !== undefined;

interface Props {
  group: Group;
  gameId: string;
  day: string;
  today: string;
  /** The furthest back the day bar goes, if not just the days the app always loads. */
  earliest?: string;
  backLabel: string;
  onDayChange: (day: string) => void;
  onGameChange: (gameId: string) => void;
  onBack: () => void;
  onHistory: () => void;
}

/** A day's posts: from the app's state, or loaded if the day is older than it holds. */
function useDayPosts(group: Group, day: string, today: string) {
  const state = useAppState();
  const { getDayPosts } = useStoreActions();
  const isOld = day < addDays(today, -HISTORY_DAYS);
  const load = useCallback(
    () => (isOld ? getDayPosts(group.id, day) : Promise.resolve({ ok: true as const, posts: [] })),
    [isOld, getDayPosts, group.id, day],
  );
  const { data, failed, retry } = useLoaded(`${group.id} ${day}`, load);
  return { posts: isOld ? (data?.posts ?? null) : state.posts, isOld, failed, retry };
}

/** One game's results for the day: everyone's full shared result and screenshot, best first. */
export function GameDetail({
  group,
  gameId,
  day,
  today,
  earliest,
  backLabel,
  onDayChange,
  onGameChange,
  onBack,
  onHistory,
}: Props) {
  const state = useAppState();
  const { posts, isOld, failed, retry } = useDayPosts(group, day, today);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const games = groupGames(state, group);
  const game = games.find((g) => g.id === gameId);
  if (!game) return null;

  const board = gameBoard({ ...state, posts: posts ?? [] }, group, game, day);
  const posted = board.filter(hasPosted).sort((a, b) => a.placement.place - b.placement.place);

  const notPosted = board.filter((e) => !e.post);

  return (
    <>
      <header className="detail-header">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          {backLabel}
        </button>
        <PlayOrAddLink game={game} showToast={setToast} />
      </header>
      <h1 className="detail-title">{game.name}</h1>
      <p className="detail-sub">
        <span>{game.ruleLabel} wins</span>
        {posts && (
          <span>
            <b>
              {posted.length} of {board.length}
            </b>{' '}
            posted
          </span>
        )}
      </p>

      <GameTabs games={games} currentId={game.id} onChange={onGameChange} />
      <DayBar day={day} today={today} earliest={earliest} onChange={onDayChange} onHistory={onHistory} />

      {failed && <LoadFailed what="this day" onRetry={retry} />}
      {!posts && !failed && (
        <p className="note" role="status">
          Loading…
        </p>
      )}

      <ol className="board" aria-label={`${game.name} results, best first`}>
        {posted.map(({ member, post, placement }) => {
          const isMe = member.id === state.currentMemberId;
          const name = isMe ? `${member.name} (you)` : member.name;
          return (
            <li key={member.id} className={`card${isMe ? ' you' : ''}${isWinner(placement) ? ' win' : ''}`}>
              <div className="card-row">
                <PlaceBadge placement={placement} />
                <span className="who">
                  {name}
                  <small>posted {timeOfDay(post.postedAt)}</small>
                  {post.result.note && <small>{post.result.note}</small>}
                </span>
                <ScoreText result={post.result} />
              </div>
              <PostBody post={post} screenshotLabel={`${member.name}’s screenshot`} isMine={isMe && !isOld} />
            </li>
          );
        })}
      </ol>

      {posts && notPosted.length > 0 && (
        <p className="waiting">
          <b>{day === today ? 'Not posted yet:' : 'Didn’t play:'}</b> {notPosted.map((e) => e.member.name).join(', ')}
        </p>
      )}

      <ChangeLink game={game} showToast={setToast} />
      <Toast toast={toast} onDone={clearToast} />
    </>
  );
}
