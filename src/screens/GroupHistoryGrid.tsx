import { AveragePlace } from '../components/AveragePlace';
import { MemberHeadings } from '../components/MemberHeadings';
import {
  MIN_AVERAGE_DAYS,
  gameFinishes,
  minDaysForBest,
  shownRecord,
  type GameRecord,
  type GroupHistory,
  type HistoryRange,
} from '../data/history';
import { groupGames, groupMembers } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group } from '../data/types';
import { plural } from '../lib/plural';

/** About how many letters of two people's names fit under a game's name. */
const MAX_NAMES = 13;

interface Props {
  group: Group;
  /** Null while it loads. */
  history: GroupHistory | null;
  range: HistoryRange;
  today: string;
  onOpenGame: (gameId: string) => void;
}

/** Everyone's average place and wins in each game, laid out like the board, with each game's record. */
export function GroupHistoryGrid({ group, history, range, today, onOpenGame }: Props) {
  const state = useAppState();
  const members = groupMembers(state, group);
  const rows = groupGames(state, group).map((game) => ({
    game,
    record: history && shownRecord(history, game),
    finishes: history && gameFinishes(history, game.id, members, range, today),
  }));

  if (history && history.finishes.length === 0) {
    return (
      <div className="history-message">
        <h2>No history yet</h2>
        <p>Today’s finishes show up here tomorrow.</p>
      </div>
    );
  }
  const daysForBest = history ? minDaysForBest(history, range, today) : MIN_AVERAGE_DAYS;
  const hasAverages = !history || rows.some((r) => r.finishes?.some((f) => f.average !== null));

  return (
    <>
      <p className="history-key">
        {hasAverages ? (
          <>
            <b>Average place.</b> Lower is better.
          </>
        ) : (
          <>
            <b>Average places</b> show after {MIN_AVERAGE_DAYS} days.
          </>
        )}
      </p>
      <div
        className="grid-wrap"
        tabIndex={0}
        aria-label="Average places and wins, scroll sideways for more people"
        aria-busy={!history}
      >
        <table className="grid history">
          <caption className="sr">
            {group.name}’s history. Each cell shows someone’s average place in a game and how many times they won.
          </caption>
          <thead>
            <tr>
              <th className="corner" scope="col">
                Game, record
              </th>
              <MemberHeadings members={members} />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ game, record, finishes }) => (
              <tr key={game.id} onClick={() => onOpenGame(game.id)}>
                <th scope="row">
                  {/* As on the board, the whole row opens the game, and the button is for keyboards and screen readers. */}
                  <button type="button" className="game-btn">
                    <span className="g">{game.name}</span>
                    {record && <RecordLine record={record} />}
                  </button>
                </th>
                {finishes
                  ? finishes.map((f) => (
                      <td key={f.member.id}>
                        <AveragePlace {...f} />
                        {f.average !== null && f.finishes && (
                          <small className="wins">{plural(f.finishes.firsts, 'win')}</small>
                        )}
                      </td>
                    ))
                  : members.map((m) => (
                      <td key={m.id}>
                        <span className="ghost" />
                      </td>
                    ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Tap a game for every day. Averages need {MIN_AVERAGE_DAYS} days
        {daysForBest > MIN_AVERAGE_DAYS && `, and being marked best needs ${daysForBest}`}. Days when only one person
        played don’t count.
      </p>
    </>
  );
}

/** "2/6 Priya". Two holders are both named if they fit. */
function RecordLine({ record }: { record: GameRecord }) {
  const state = useAppState();
  const names = record.holders.map((post) => state.members.find((m) => m.id === post.memberId)?.name ?? '');
  const [first] = record.holders;
  if (!first) return null;
  const { main, suffix = '' } = first.result.display;
  const all = names.join(', ');
  return (
    <span className="rule record-line">
      <span className="sr">Record </span>
      {main}
      {suffix} {names.length < 2 || all.length <= MAX_NAMES ? all : `${names[0]} +${names.length - 1}`}
    </span>
  );
}
