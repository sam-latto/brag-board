import { useState } from 'react';
import { Chevron } from '../components/Icons';
import { DayBar } from '../components/DayBar';
import { PhotoViewer } from '../components/PhotoViewer';
import { PlayLink } from '../components/PlayLink';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { ScreenshotInput } from '../components/ScreenshotInput';
import { gameBoard, groupGames, type BoardEntry } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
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
  const { attachScreenshot } = useStoreActions();
  const [viewing, setViewing] = useState<{ url: string; label: string } | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

  const games = groupGames(state, group);
  const game = games.find((g) => g.id === gameId);
  if (!game) return null;

  const board = gameBoard(state, group, game, day);
  const posted = board.filter(hasPosted).sort((a, b) => a.placement.place - b.placement.place);

  async function addScreenshot(postId: string, screenshot: Blob) {
    const saved = await attachScreenshot(postId, screenshot);
    setAttachError(saved.ok ? null : saved.error);
  }
  const notPosted = board.filter((e) => !e.post);

  return (
    <>
      <header className="detail-header">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          {group.name}
        </button>
        <PlayLink game={game} className="play">
          Play {game.name}
        </PlayLink>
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
          const { screenshotUrl } = post;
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
              <div className="card-body">
                {/* Shared text is rendered as plain text: React escapes it, and links stay unclickable. */}
                <pre className="share">{post.text}</pre>
                {screenshotUrl ? (
                  <button
                    type="button"
                    className="thumb"
                    aria-label={`Open ${member.name}’s screenshot`}
                    onClick={() => setViewing({ url: screenshotUrl, label: `${member.name}’s screenshot` })}
                  >
                    <img src={screenshotUrl} alt="" />
                  </button>
                ) : (
                  isMe && (
                    <ScreenshotInput className="attach" onPicked={(blob) => addScreenshot(post.id, blob)}>
                      + Add a screen&shy;shot
                    </ScreenshotInput>
                  )
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {attachError && (
        <p className="error detail-error" role="alert">
          {attachError}
        </p>
      )}

      {notPosted.length > 0 && (
        <p className="waiting">
          <b>{day === today ? 'Not posted yet:' : 'Didn’t play:'}</b> {notPosted.map((e) => e.member.name).join(', ')}
        </p>
      )}

      {viewing && <PhotoViewer url={viewing.url} label={viewing.label} onClose={() => setViewing(null)} />}
    </>
  );
}
