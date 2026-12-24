import { useCallback, useState } from 'react';
import { BoardHeader, type BoardNav } from '../components/BoardHeader';
import { OfferPostSheet } from '../components/OfferPostSheet';
import { PlayOrPost } from '../components/PlayOrPost';
import { ScoreText } from '../components/Score';
import { Toast, type ToastMessage } from '../components/Toast';
import { offerToPost } from '../data/posting';
import { bestPostIds, hasRecentPost, myGames, myPosts } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { Post } from '../data/types';
import { HISTORY_DAYS } from '../data/validation';
import type { GameDefinition } from '../games/types';
import { addDays, weekdayAndDate } from '../lib/dates';
import { plural } from '../lib/plural';

interface Props extends BoardNav {
  today: string;
  /** A game added since the app opened: until it has a score, the note says how to post one. */
  newGameId?: string;
  /** Right after adding that game: the result pasted to add it, to offer posting. */
  pastedSample?: string;
  /** Right after taking a game off this page, to say so and offer Undo. */
  removedGame?: GameDefinition;
  onOpenGame: (gameId: string) => void;
  onAddGame: () => void;
}

/** Your own page: every game you've posted or added, minus ones you've removed, with your scores by day (docs/design/my-games.md). */
export function MyGames({ today, newGameId, pastedSample, removedGame, onOpenGame, onAddGame, ...nav }: Props) {
  const state = useAppState();
  const games = myGames(state);
  const newGame = games.find((g) => g.id === newGameId);
  const added: ToastMessage | null = newGame ? { message: `Added ${newGame.name} to My games` } : null;

  // Worked out once, when the page opens: posting changes the state while the sheet is still closing.
  const [offer, setOffer] = useState(() =>
    newGame && pastedSample ? offerToPost(state, newGame, pastedSample, today) : null,
  );
  const { addToMyGames } = useStoreActions();
  const [undoError, setUndoError] = useState<string | null>(null);
  async function putBack(game: GameDefinition) {
    const saved = await addToMyGames(game.id);
    if (!saved.ok) setUndoError(saved.error);
  }
  const [toast, setToast] = useState<ToastMessage | null>(() => {
    if (removedGame) {
      return { message: `Removed ${removedGame.name} from My games`, undo: () => void putBack(removedGame) };
    }
    return pastedSample && !offer ? added : null;
  });
  const clearToast = useCallback(() => setToast(null), [setToast]);

  return (
    <>
      <BoardHeader current={null} {...nav}>
        <span className="count">{games.length ? plural(games.length, 'game') : 'No games yet'}</span>
        <button type="button" className="group-settings" onClick={onAddGame}>
          + Add a game
        </button>
      </BoardHeader>

      {games.length === 0 ? (
        <div className="my-games-empty">
          <h2 className="section-label">{hasRecentPost(state) ? 'No games here' : 'Post your first score'}</h2>
          <p>
            Play a game, tap Share or Copy in it, then tap <b>+ Post</b>. Every game you post shows up here.
          </p>
          <button type="button" className="textbtn" onClick={() => nav.onOpenProfile()}>
            See suggested games
          </button>
        </div>
      ) : (
        <>
          <DayGrid games={games} today={today} onOpenGame={onOpenGame} onPost={nav.onPost} />
          <p className="note">
            {newGame && myPosts(state, newGame.id).length === 0 ? (
              <>
                <b>{newGame.name} has no scores yet.</b> Tap Copy in the game, then <b>+ Post</b>.
              </>
            ) : (
              `Swipe sideways for earlier days, up to ${HISTORY_DAYS} days back. Tap a game for its full results.`
            )}
          </p>
        </>
      )}

      {undoError && (
        <p className="error detail-error" role="alert">
          {undoError}
        </p>
      )}
      <Toast toast={toast} onDone={clearToast} />
      {offer && (
        <OfferPostSheet
          offer={offer}
          onClose={(posted) => {
            setOffer(null);
            if (!posted) setToast(added);
          }}
        />
      )}
    </>
  );
}

interface GridProps {
  games: GameDefinition[];
  today: string;
  onOpenGame: (gameId: string) => void;
  onPost: () => void;
}

/** Like a group's board, with days as columns, today first. */
function DayGrid({ games, today, onOpenGame, onPost }: GridProps) {
  const state = useAppState();
  const days = Array.from({ length: HISTORY_DAYS + 1 }, (_, i) => addDays(today, -i));

  return (
    <div className="grid-wrap ruled" tabIndex={0} aria-label="Your scores, scroll sideways for earlier days">
      <table className="grid">
        <caption className="sr">Your scores by day, today first. Your best score in each game is marked.</caption>
        <thead>
          <tr>
            <th className="corner" scope="col">
              Game
            </th>
            {days.map((day) => (
              <th key={day} scope="col" className={day === today ? 'you' : undefined}>
                {day === today ? 'Today' : weekdayAndDate(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {games.map((game) => {
            const posts = myPosts(state, game.id);
            const best = bestPostIds(posts, game);
            const byDay = new Map(posts.map((p) => [p.day, p]));
            return (
              // As on a group's board: the whole row opens the game, and the button's click bubbles up to it.
              <tr key={game.id} onClick={() => onOpenGame(game.id)}>
                <th scope="row">
                  <button type="button" className="game-btn">
                    <span className="g">{game.name}</span>
                    <span className="rule">{game.ruleLabel}</span>
                  </button>
                </th>
                {days.map((day) => {
                  const post = byDay.get(day);
                  return (
                    <td key={day} className={day === today ? 'you' : undefined}>
                      {post ? (
                        <DayScore post={post} isBest={best.has(post.id)} />
                      ) : day === today ? (
                        <PlayOrPost game={game} onPost={onPost} />
                      ) : (
                        <>
                          <span className="dash" aria-hidden="true">
                            —
                          </span>
                          <span className="sr">didn’t play</span>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DayScore({ post: { result }, isBest }: { post: Post; isBest: boolean }) {
  return (
    <span className={isBest ? 'cell win' : 'cell'}>
      <ScoreText result={result} />
      {isBest && <span className="pl podium">best</span>}
      {/* "Gave up" already says so in words. */}
      {result.failed && result.display.kind !== 'word' && <span className="pl fw">fail</span>}
    </span>
  );
}
