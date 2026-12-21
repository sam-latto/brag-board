import { BoardSuggestion } from '../components/BoardSuggestion';
import { DayBar } from '../components/DayBar';
import { GroupSwitcher } from '../components/GroupSwitcher';
import { GearIcon } from '../components/Icons';
import { PlayLink } from '../components/PlayLink';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { gameBoard, groupGames, groupMembers, hasPostedOn, hasRecentPost, myGroups } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group } from '../data/types';
import { gameLink } from '../games/links';
import type { GameDefinition } from '../games/types';
import { shortDate } from '../lib/dates';
import { plural } from '../lib/plural';

/** The first letter of a member's name, shown on the profile button. */
const initial = (name: string) => name.slice(0, 1).toUpperCase();

/**
 * Your own empty cell for today: "Play" opens the game itself (then post with
 * "+ Post" up top). A game without a link (custom games) shows "Post", which
 * opens the post sheet.
 */
function PlayOrPost({ game, onPost }: { game: GameDefinition; onPost: () => void }) {
  if (gameLink(game)) {
    return (
      <PlayLink game={game} className="add">
        Play
      </PlayLink>
    );
  }
  return (
    <button
      type="button"
      className="add"
      aria-label={`Post your ${game.name} score`}
      onClick={(e) => {
        e.stopPropagation();
        onPost();
      }}
    >
      Post
    </button>
  );
}

interface Props {
  group: Group;
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  onGroupChange: (groupId: string) => void;
  onOpenGame: (gameId: string) => void;
  /** Opens your profile, at a suggested game's card if given. */
  onOpenProfile: (focusGameId?: string) => void;
  onOpenGroupSettings: () => void;
  onCreateOrJoin: () => void;
  onPost: () => void;
}

/** The main screen: members as columns, games as rows, score and place in each cell. */
export function GroupGrid({
  group,
  day,
  today,
  onDayChange,
  onGroupChange,
  onOpenGame,
  onOpenProfile,
  onOpenGroupSettings,
  onCreateOrJoin,
  onPost,
}: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  const members = groupMembers(state, group);
  const games = groupGames(state, group);
  // Until you've posted in the loaded history, the note under the grid says how to post.
  const hasPosted = hasRecentPost(state);

  return (
    <>
      <header className="app-header">
        <div className="top">
          <span className="brand">Brag Board</span>
          <button type="button" className="post-top" aria-label="Post a score" onClick={onPost}>
            + Post
          </button>
          <button
            type="button"
            className="me"
            aria-label={`Your profile, ${me?.name ?? ''}`}
            onClick={() => onOpenProfile()}
          >
            {me && initial(me.name)}
          </button>
        </div>
        <GroupSwitcher
          groups={myGroups(state)}
          current={group}
          onSelect={onGroupChange}
          onCreateOrJoin={onCreateOrJoin}
        />
        <div className="group-meta">
          <span className="count">{plural(group.memberIds.length, 'person', 'people')}</span>
          <button type="button" className="group-settings" onClick={onOpenGroupSettings}>
            <GearIcon />
            Group settings
          </button>
        </div>
      </header>

      <DayBar day={day} today={today} onChange={onDayChange} />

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
              {members.map((m) => {
                const isMe = m.id === state.currentMemberId;
                return (
                  <th key={m.id} scope="col" className={isMe ? 'you' : undefined}>
                    {m.name}
                    {isMe && ' (you)'}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {games.map((game) => (
              // The whole row opens the game. The button gives keyboard and screen reader users
              // the same action: its click bubbles up to the row.
              <tr key={game.id} onClick={() => onOpenGame(game.id)}>
                <th scope="row">
                  <button type="button" className="game-btn">
                    <span className="g">{game.name}</span>
                    <span className="rule">{game.ruleLabel}</span>
                  </button>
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
                        <PlayOrPost game={game} onPost={onPost} />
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
      {day === today && hasPostedOn(state, today) && (
        <BoardSuggestion memberId={state.currentMemberId} today={today} onOpen={onOpenProfile} />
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
