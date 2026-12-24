import { useCallback, useState } from 'react';
import { ChangeLink, PlayOrAddLink } from '../components/GameLink';
import { Chevron } from '../components/Icons';
import { DayBar } from '../components/DayBar';
import { PostBody } from '../components/PostBody';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { Toast, type ToastMessage } from '../components/Toast';
import { gameBoard, groupGames, type BoardEntry } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group, Post } from '../data/types';
import { timeOfDay } from '../lib/dates';
import type { Placement } from '../ranking/rank';

type PostedEntry = BoardEntry & { post: Post; placement: Placement };
const hasPosted = (e: BoardEntry): e is PostedEntry => e.post !== undefined && e.placement !== undefined;

interface Props {
  group: Group;
  gameId: string;
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  onGameChange: (gameId: string) => void;
  onBack: () => void;
}

/** One game's results for the day: everyone's full shared result and screenshot, best first. */
export function GameDetail({ group, gameId, day, today, onDayChange, onGameChange, onBack }: Props) {
  const state = useAppState();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const games = groupGames(state, group);
  const game = games.find((g) => g.id === gameId);
  if (!game) return null;

  const board = gameBoard(state, group, game, day);
  const posted = board.filter(hasPosted).sort((a, b) => a.placement.place - b.placement.place);

  const notPosted = board.filter((e) => !e.post);

  return (
    <>
      <header className="detail-header">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          {group.name}
        </button>
        <PlayOrAddLink game={game} showToast={setToast} />
      </header>
      <h1 className="detail-title">{game.name}</h1>
      <p className="detail-sub">
        <span>{game.ruleLabel} wins</span>
        <span>
          <b>
            {posted.length} of {board.length}
          </b>{' '}
          posted
        </span>
      </p>

      <nav className="chips" aria-label="Other games">
        {games.map((g) => (
          <button
            key={g.id}
            type="button"
            aria-current={g.id === game.id ? 'page' : undefined}
            onClick={() => onGameChange(g.id)}
          >
            {g.name}
          </button>
        ))}
      </nav>

      <DayBar day={day} today={today} onChange={onDayChange} />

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
              <PostBody post={post} screenshotLabel={`${member.name}’s screenshot`} isMine={isMe} />
            </li>
          );
        })}
      </ol>

      {notPosted.length > 0 && (
        <p className="waiting">
          <b>{day === today ? 'Not posted yet:' : 'Didn’t play:'}</b> {notPosted.map((e) => e.member.name).join(', ')}
        </p>
      )}

      <ChangeLink game={game} showToast={setToast} />
      <Toast toast={toast} onDone={clearToast} />
    </>
  );
}
