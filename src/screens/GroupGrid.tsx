import { Avatar, initial } from '../components/Avatar';
import { DayBar } from '../components/DayBar';
import { GroupSwitcher } from '../components/GroupSwitcher';
import { PlaceBadge, ScoreText } from '../components/Score';
import { gameBoard, groupGames, groupMembers, myGroups } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group } from '../data/types';
import { shortDate } from '../lib/dates';

interface Props {
  group: Group;
  day: string;
  today: string;
  onDayChange: (day: string) => void;
  onGroupChange: (groupId: string) => void;
  onOpenGame: (gameId: string) => void;
  onOpenProfile: () => void;
  onInvite: () => void;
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
  onInvite,
  onCreateOrJoin,
  onPost,
}: Props) {
  const state = useAppState();
  const me = state.members.find((m) => m.id === state.currentMemberId);
  const members = groupMembers(state, group);
  const games = groupGames(state, group);

  return (
    <>
      <header className="app-header">
        <div className="top">
          <span className="brand">Brag Board</span>
          <button type="button" className="me" aria-label={`Your profile, ${me?.name ?? ''}`} onClick={onOpenProfile}>
            {me && initial(me.name)}
          </button>
        </div>
        <GroupSwitcher
          groups={myGroups(state)}
          current={group}
          onSelect={onGroupChange}
          onInvite={onInvite}
          onCreateOrJoin={onCreateOrJoin}
        />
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
                    <Avatar name={m.name} />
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
                        <>
                          <ScoreText result={post.result} />
                          <PlaceBadge placement={placement} />
                        </>
                      ) : isMe && day === today ? (
                        <button
                          type="button"
                          className="add"
                          aria-label={`Add your ${game.name} score`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPost();
                          }}
                        >
                          + Add
                        </button>
                      ) : (
                        <>
                          <span className="dash" aria-hidden="true">
                            —
                          </span>
                          <span className="wait">{day === today ? 'not yet' : 'didn’t play'}</span>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">Swipe sideways for more people. Tap a game for its full board. * = Wordle hard mode.</p>

      <div className="postbar">
        <button type="button" className="primary" onClick={onPost}>
          + Post a score
        </button>
        <p className="post-hint">Paste a result or share it straight from the game</p>
      </div>
    </>
  );
}
