import { useCallback, useState } from 'react';
import { ChangeLink, PlayOrAddLink } from '../components/GameLink';
import { Chevron } from '../components/Icons';
import { PlayOrPost } from '../components/PlayOrPost';
import { PostBody } from '../components/PostBody';
import { ScoreText } from '../components/Score';
import { Toast, type ToastMessage } from '../components/Toast';
import { useAddToGroup } from '../components/useAddToGroup';
import { bestPostIds, myGames, myGroups, myPosts } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import { HISTORY_DAYS } from '../data/validation';
import type { GameDefinition } from '../games/types';
import { addDays, shortDate, timeOfDay } from '../lib/dates';

interface Props {
  gameId: string;
  today: string;
  onBack: () => void;
  onPost: () => void;
  /** After taking the game off My games. */
  onRemoved: (game: GameDefinition) => void;
}

/** One of your games: your results as pasted, newest first (docs/design/my-games.md, frames 10 and 12). */
export function MyGameDetail({ gameId, today, onBack, onPost, onRemoved }: Props) {
  const state = useAppState();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const game = myGames(state).find((g) => g.id === gameId);
  if (!game) return null;

  const posts = myPosts(state, game.id);
  const best = bestPostIds(posts, game);
  // The app loads one day more than this, so a game played daily doesn't say "15 in the last 14 days".
  const recent = posts.filter((p) => p.day > addDays(today, -HISTORY_DAYS));
  const dayLabel = (day: string) => (day === today ? 'Today' : shortDate(day));

  return (
    <>
      <header className="detail-header">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          My games
        </button>
        <PlayOrAddLink game={game} showToast={setToast} />
      </header>
      <h1 className="detail-title">{game.name}</h1>
      <p className="detail-sub">
        <span>{game.ruleLabel} wins</span>
        <span>
          <b>{recent.length}</b> in the last {HISTORY_DAYS} days
        </span>
      </p>

      <GroupRow game={game} hasScores={posts.length > 0} onAdded={(message) => setToast({ message })} />

      <ol className="board" aria-label={`Your ${game.name} results, newest first`}>
        {posts[0]?.day !== today && (
          <li className="card">
            <div className="card-row">
              <span className="who">
                Today
                <small>Not posted yet</small>
              </span>
              <PlayOrPost game={game} onPost={onPost} />
            </div>
          </li>
        )}
        {posts.map((post) => (
          <li key={post.id} className={best.has(post.id) ? 'card win' : 'card'}>
            <div className="card-row">
              <span className="who">
                {dayLabel(post.day)}
                <small>posted {timeOfDay(post.postedAt)}</small>
                {post.result.note && <small>{post.result.note}</small>}
              </span>
              {best.has(post.id) && <span className="pl">best</span>}
              {post.result.failed && post.result.display.kind !== 'word' && <span className="fw">fail</span>}
              <ScoreText result={post.result} />
            </div>
            <PostBody
              post={post}
              screenshotLabel={`your screenshot from ${post.day === today ? 'today' : shortDate(post.day)}`}
              isMine
            />
          </li>
        ))}
      </ol>

      <ChangeLink game={game} showToast={setToast} />
      <RemoveGame game={game} onRemoved={() => onRemoved(game)} />

      <Toast toast={toast} onDone={clearToast} />
    </>
  );
}

/** "Remove from My games". It doesn't ask first: nothing is lost, and My games then offers Undo. */
function RemoveGame({ game, onRemoved }: { game: GameDefinition; onRemoved: () => void }) {
  const { removeFromMyGames } = useStoreActions();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setError(null);
    setRemoving(true);
    const removed = await removeFromMyGames(game.id);
    setRemoving(false);
    if (removed.ok) onRemoved();
    else setError(removed.error);
  }

  return (
    <div className="page-end">
      <button type="button" className="textbtn danger" disabled={removing} onClick={remove}>
        Remove from My games
      </button>
      <p className="hint">Your scores are kept, and groups that play it keep it. You can add it again any time.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface GroupRowProps {
  game: GameDefinition;
  hasScores: boolean;
  /** After adding it, with a line for the toast. */
  onAdded: (message: string) => void;
}

/** Whether your groups play this game, and a way to add it. Hidden once they all do, or if you're in none. */
function GroupRow({ game, hasScores, onAdded }: GroupRowProps) {
  const state = useAppState();
  const note = `Everyone in the group will see it${hasScores ? `, with your scores from the last ${HISTORY_DAYS} days` : ''}.`;
  const { addTo, add, saving, error, sheet } = useAddToGroup(onAdded, note);
  const groups = myGroups(state);
  const playing = groups.filter((g) => g.gameIds.includes(game.id));

  return (
    <>
      {playing.length < groups.length && (
        <div className="group-row">
          <span>
            {playing.length === 0
              ? 'Not on a group’s board'
              : playing.length === 1
                ? `On ${playing[0]!.name}’s board`
                : `On ${playing.length} of your groups’ boards`}
          </span>
          <button type="button" className="secondary" disabled={saving} onClick={() => add(game)}>
            Add to {addTo}
          </button>
        </div>
      )}
      {error && (
        <p className="error detail-error" role="alert">
          {error}
        </p>
      )}
      {sheet}
    </>
  );
}
