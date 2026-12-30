import { useCallback, useState, type ReactNode } from 'react';
import { Average } from '../components/Average';
import { Dash } from '../components/Dash';
import { PlayOrAddLink } from '../components/GameLink';
import { GameTabs } from '../components/GameTabs';
import { Chevron } from '../components/Icons';
import { LoadFailed } from '../components/LoadFailed';
import { MemberHeadings } from '../components/MemberHeadings';
import { isWinner, PlaceBadge, ScoreText } from '../components/Score';
import { Toast, type ToastMessage } from '../components/Toast';
import {
  byAverage,
  gameFinishes,
  hasOlderDays,
  RECENT_DAYS,
  shownRecord,
  withAverageStyle,
  type AverageKind,
  type GameRecord,
  type GroupHistory,
  type HistoryRange,
} from '../data/history';
import { gameBoard, groupGames, groupMembers, type BoardEntry } from '../data/selectors';
import { useAppState } from '../data/store';
import type { Group, Post } from '../data/types';
import { useGameDays } from '../data/useGameDays';
import { HISTORY_DAYS } from '../data/validation';
import type { GameDefinition } from '../games/types';
import { addDays, localDay, monthAndDay, shortDate } from '../lib/dates';
import { plural } from '../lib/plural';

interface Props {
  group: Group;
  game: GameDefinition;
  /** Null while it loads, or if it couldn't. */
  history: GroupHistory | null;
  range: HistoryRange;
  averageKind: AverageKind;
  /** The buttons that pick the kind of average. */
  averageToggle: ReactNode;
  today: string;
  /** The bar that says which days are showing. */
  historyBar: ReactNode;
  onShowAllTime: () => void;
  onOpenDay: (day: string) => void;
  onGameChange: (gameId: string) => void;
  onBack: () => void;
  /** Shown in place of the history if it couldn't load. */
  failed: ReactNode;
}

/** One game's history in a group: its record, everyone's finishes, and every finished day. */
export function GameHistory({
  group,
  game,
  history,
  range,
  averageKind,
  averageToggle,
  today,
  historyBar,
  onShowAllTime,
  onOpenDay,
  onGameChange,
  onBack,
  failed,
}: Props) {
  const state = useAppState();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const record = history && shownRecord(history, game);
  const isEmpty = history !== null && !history.firstDays[game.id];

  return (
    <>
      <header className="detail-header">
        <button type="button" className="back" onClick={onBack}>
          <Chevron dir="left" />
          {group.name} history
        </button>
        <PlayOrAddLink game={game} showToast={setToast} />
      </header>
      <h1 className="detail-title">{game.name}</h1>
      <p className="detail-sub">
        <span>{game.ruleLabel} wins</span>
      </p>
      <GameTabs games={groupGames(state, group)} currentId={game.id} onChange={onGameChange} />
      {historyBar}

      {failed}
      {record && <RecordRow record={record} onOpenDay={onOpenDay} />}
      {isEmpty && (
        <div className="history-message">
          <h2>No history yet</h2>
          <p>Finished days show up here the day after.</p>
        </div>
      )}
      {history && !isEmpty && (
        <>
          {averageToggle}
          <FinishesTable
            group={group}
            game={withAverageStyle(game, history)}
            history={history}
            range={range}
            averageKind={averageKind}
            today={today}
          />
          <DayList
            group={group}
            game={game}
            history={history}
            range={range}
            today={today}
            onShowAllTime={onShowAllTime}
            onOpenDay={onOpenDay}
          />
        </>
      )}
      <Toast toast={toast} onDone={clearToast} />
    </>
  );
}

/** Who set the record and when (tapping it opens that day), and who has equalled it. */
function RecordRow({ record, onOpenDay }: { record: GameRecord; onOpenDay: (day: string) => void }) {
  const state = useAppState();
  const nameOf = (post: Post) => state.members.find((m) => m.id === post.memberId)?.name ?? '';
  const [first, ...others] = record.holders;
  if (!first) return null;
  return (
    <button type="button" className="record" onClick={() => onOpenDay(first.day)}>
      <span>
        Record, set by {nameOf(first)} on <u>{monthAndDay(first.day)}</u>
        {others.length > 0 && <small>Equalled by {others.map(nameOf).join(', ')}</small>}
      </span>
      <ScoreText result={first.result} />
    </button>
  );
}

interface FinishesProps {
  group: Group;
  game: GameDefinition;
  history: GroupHistory;
  range: HistoryRange;
  averageKind: AverageKind;
  today: string;
}

function FinishesTable({ group, game, history, range, averageKind, today }: FinishesProps) {
  const state = useAppState();
  const members = groupMembers(state, group);
  const rows = gameFinishes(history, game, members, range, averageKind, today).sort(byAverage(game, averageKind));
  const hasThirds = members.length > 2;
  return (
    <table className="finishes">
      <caption className="sr">
        Average {averageKind}s, best first, and how many times each person came 1st, 2nd and 3rd
      </caption>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Average {averageKind}</th>
          <th scope="col">1st</th>
          <th scope="col">2nd</th>
          {hasThirds && <th scope="col">3rd</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.member.id}>
            <th scope="row">
              {row.member.name}
              {row.member.id === state.currentMemberId && ' (you)'}
            </th>
            <td>
              <Average game={game} kind={averageKind} row={row} />
            </td>
            <td>{row.finishes?.firsts}</td>
            <td>{row.finishes?.seconds}</td>
            {hasThirds && <td>{row.finishes?.thirds}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface DayListProps {
  group: Group;
  game: GameDefinition;
  history: GroupHistory;
  range: HistoryRange;
  today: string;
  onShowAllTime: () => void;
  onOpenDay: (day: string) => void;
}

/** Every finished day anyone played, newest first, with everyone's score and place. */
function DayList({ group, game, history, range, today, onShowAllTime, onOpenDay }: DayListProps) {
  const state = useAppState();
  const members = groupMembers(state, group);
  const { days, status, loadMore } = useGameDays(group.id, game.id, today);

  const isRecentOnly = range === 'recent' && hasOlderDays(history, today);
  const start = addDays(today, -RECENT_DAYS);
  // Days loaded earlier can still hold scores from someone who has since left the group.
  const shown = days.filter(
    ({ day, posts }) => (!isRecentOnly || day >= start) && posts.some((p) => members.some((m) => m.id === p.memberId)),
  );
  const oldest = days.at(-1)?.day ?? today;
  const first = history.firstDays[game.id] ?? today;
  const hasMore = first < oldest;
  const hasMoreInRange = hasMore && (!isRecentOnly || oldest > start);

  return (
    <>
      <h2 className="history-heading">Day by day</h2>
      {shown.length > 0 && (
        <div className="grid-wrap ruled" tabIndex={0} aria-label="Scores by day, scroll sideways for more people">
          <table className="grid days">
            <caption className="sr">{game.name} scores and places by day, newest first</caption>
            <thead>
              <tr>
                <th className="corner" scope="col">
                  Day
                </th>
                <MemberHeadings members={members} />
              </tr>
            </thead>
            <tbody>
              {shown.map(({ day, posts }) => {
                const board = gameBoard({ ...state, posts }, group, game, day);
                return (
                  <tr key={day} onClick={() => onOpenDay(day)}>
                    <th scope="row">
                      <button type="button" className="day-btn">
                        {shortDate(day)}
                      </button>
                    </th>
                    {board.map((entry) => (
                      <td
                        key={entry.member.id}
                        className={entry.member.id === state.currentMemberId ? 'you' : undefined}
                      >
                        <DayCell entry={entry} board={board} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {status === 'failed' ? (
        <LoadFailed what="the days" onRetry={loadMore} />
      ) : status === 'loading' ? (
        <p className="note" role="status">
          Loading days…
        </p>
      ) : hasMoreInRange ? (
        <button type="button" className="secondary wide" onClick={loadMore}>
          Show earlier days
        </button>
      ) : (
        isRecentOnly &&
        first < start && (
          <button type="button" className="secondary wide" onClick={onShowAllTime}>
            See all time
          </button>
        )
      )}
      <LateJoiners group={group} since={isRecentOnly ? start : first} />
    </>
  );
}

function DayCell({ entry: { post, placement }, board }: { entry: BoardEntry; board: BoardEntry[] }) {
  if (!post || !placement) return <Dash />;
  // Neither a day alone nor one nobody finished has a winner here, unlike on the daily board.
  const played = board.filter((e) => e.placement);
  const isAlone = played.length === 1;
  const allFailed = played.every((e) => e.placement?.failed);
  return (
    <span className={isWinner(placement) && !isAlone ? 'cell win' : 'cell'}>
      <ScoreText result={post.result} />
      {isAlone ? (
        <span className="pl">only one</span>
      ) : allFailed ? (
        <span className="pl fw">fail</span>
      ) : (
        <PlaceBadge placement={placement} />
      )}
    </span>
  );
}

/** Says whose scores start partway through the days showing, and why. */
function LateJoiners({ group, since }: { group: Group; since: string }) {
  const state = useAppState();
  const lines = groupMembers(state, group).flatMap((m) => {
    const joinedAt = group.joinedAt?.[m.id];
    if (!joinedAt) return [];
    const countsFrom = addDays(joinedAt.slice(0, 10), -HISTORY_DAYS);
    if (countsFrom <= since) return [];
    const joined = monthAndDay(localDay(new Date(joinedAt)));
    return [`${m.name} joined ${joined}, so scores count from ${monthAndDay(countsFrom)}.`];
  });
  if (lines.length === 0) return null;
  return (
    <p className="note">
      {lines.length <= 2
        ? lines.join(' ')
        : `${plural(lines.length, 'person', 'people')} joined later, so their scores count from ${HISTORY_DAYS} days before that.`}
    </p>
  );
}
