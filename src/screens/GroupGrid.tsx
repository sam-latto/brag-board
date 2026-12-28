import type { ReactNode } from 'react';
import type { BoardNav } from '../components/BoardHeader';
import { BoardSuggestion } from '../components/BoardSuggestion';
import { DayBar } from '../components/DayBar';
import { GameRowName } from '../components/GameRowName';
import { GroupHeader } from '../components/GroupHeader';
import { MemberHeadings } from '../components/MemberHeadings';
import { PlayOrPost } from '../components/PlayOrPost';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { gameBoard, groupGames, groupMembers, hasPostedOn, hasRecentPost } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group } from '../data/types';
import { shortDate } from '../lib/dates';

interface Props extends BoardNav {
  group: Group;
  day: string;
  today: string;
  /** Above the day: the offer to set up the Share menu, if there is one. */
  setupCard?: ReactNode;
  /** Whether "A game you might like" can show. */
  allowIdeas?: boolean;
  onDayChange: (day: string) => void;
  onOpenGame: (gameId: string) => void;
  onOpenGroupSettings: () => void;
  onOpenHistory: () => void;
}

/** The main screen: members as columns, games as rows, score and place in each cell. */
export function GroupGrid({
  group,
  day,
  today,
  setupCard,
  allowIdeas = true,
  onDayChange,
  onOpenGame,
  onOpenHistory,
  onOpenGroupSettings,
  ...nav
}: Props) {
  const state = useAppState();
  const members = groupMembers(state, group);
  const games = groupGames(state, group);
  // Until you've posted in the loaded history, the note under the grid says how to post.
  const hasPosted = hasRecentPost(state);

  return (
    <>
      <GroupHeader group={group} onOpenGroupSettings={onOpenGroupSettings} {...nav} />

      {setupCard}

      <DayBar day={day} today={today} onChange={onDayChange} onHistory={onOpenHistory} />

      <div className="grid-wrap" tabIndex={0} aria-label="Scores, scroll sideways for more people">
        <table className="grid">
          <caption className="sr">
            {group.name} scores for {shortDate(day)}. Each cell shows score and place in the group.
          </caption>
          <thead>
            <tr>
              <th className="corner" scope="col">
                Game
              </th>
              <MemberHeadings members={members} />
            </tr>
          </thead>
          <tbody>
            {games.map((game) => (
              <tr key={game.id} onClick={() => onOpenGame(game.id)}>
                <th scope="row">
                  <GameRowName game={game} />
                </th>
                {gameBoard(state, group, game, day).map(({ member, post, placement }) => {
                  const isMe = member.id === state.currentMemberId;
                  return (
                    <td key={member.id} className={isMe ? 'you' : undefined}>
                      {post && placement ? (
                        <span className={isWinner(placement) ? 'cell win' : 'cell'}>
                          <ScoreText result={post.result} />
                          <PlaceBadge placement={placement} />
                        </span>
                      ) : isMe && day === today ? (
                        <PlayOrPost game={game} onPost={nav.onPost} />
                      ) : (
                        <span className="cell">
                          <span className="dash" aria-hidden="true">
                            —
                          </span>
                          <span className="wait">{day === today ? 'not yet' : 'didn’t play'}</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {allowIdeas && day === today && hasPostedOn(state, today) && (
        <BoardSuggestion memberId={state.currentMemberId} today={today} onOpen={nav.onOpenProfile} />
      )}
      <p className="note">
        {hasPosted ? (
          'Swipe sideways for more people. Tap a game for its full board. * = Wordle hard mode.'
        ) : (
          <>
            Played? Tap Copy in the game, then <b>+ Post</b>.
          </>
        )}
      </p>
    </>
  );
}
