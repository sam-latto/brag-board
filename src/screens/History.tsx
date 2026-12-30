import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AverageToggle } from '../components/AverageToggle';
import type { BoardNav } from '../components/BoardHeader';
import { GroupHeader } from '../components/GroupHeader';
import { HistoryBar } from '../components/HistoryBar';
import { LoadFailed } from '../components/LoadFailed';
import { usePhoneBack } from '../components/usePhoneBack';
import { firstDay, type AverageKind, type HistoryRange } from '../data/history';
import { groupGames } from '../data/selectors';
import { useAppState, useStoreActions } from '../data/store';
import type { Group } from '../data/types';
import { useLoaded } from '../data/useLoaded';
import { GameDetail } from './GameDetail';
import { GameHistory } from './GameHistory';
import { GroupHistoryGrid } from './GroupHistoryGrid';

interface Props extends BoardNav {
  group: Group;
  today: string;
  range: HistoryRange;
  onRangeChange: (range: HistoryRange) => void;
  averageKind: AverageKind;
  onAverageKindChange: (kind: AverageKind) => void;
  /** Start on this game's history rather than the whole group's. */
  initialGameId?: string;
  /** Back to the day's scores: a game's page if given, or else the board. */
  onScores: (gameId?: string) => void;
  onOpenGroupSettings: () => void;
}

/** A group's history: the grid of finishes, then one game's, then one of its days (docs/design/group-history.md). */
export function History({
  group,
  today,
  range,
  onRangeChange,
  averageKind,
  onAverageKindChange,
  initialGameId,
  onScores,
  onOpenGroupSettings,
  ...nav
}: Props) {
  const state = useAppState();
  const { getGroupHistory } = useStoreActions();
  const { data, failed, retry } = useLoaded(
    group.id,
    useCallback(() => getGroupHistory(group.id), [getGroupHistory, group.id]),
  );
  const history = data?.history ?? null;

  const [gameId, setGameId] = useState(initialGameId);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const game = groupGames(state, group).find((g) => g.id === gameId);

  const [cameFromGame, setCameFromGame] = useState(initialGameId !== undefined);

  // A day opens over the game's history, which stays as it was: its days, and how far down it was scrolled.
  const scrolledTo = useRef(0);
  const isDayOpen = openDay !== null;
  useLayoutEffect(() => {
    window.scrollTo(0, isDayOpen ? 0 : scrolledTo.current);
  }, [gameId, isDayOpen]);
  const showDay = (day: string) => {
    scrolledTo.current = window.scrollY;
    setOpenDay(day);
  };
  /** Another game, or the whole group (undefined), from the top. An open day stays open. */
  const showGame = (id: string | undefined) => {
    scrolledTo.current = 0;
    setGameId(id);
    if (!id) setCameFromGame(false);
  };

  // The phone's Back goes to the board. From a game it goes to the group's history first, or to the
  // game's page if they came from there. An open day's own back button goes on top of these.
  usePhoneBack(() => onScores());
  usePhoneBack(() => (cameFromGame ? onScores(game?.id) : showGame(undefined)), game !== undefined);

  const failedMessage = failed && <LoadFailed what="the history" onRetry={retry} />;
  const historyBar = (
    <HistoryBar
      history={history}
      loading={!history && !failed}
      range={range}
      today={today}
      onRangeChange={onRangeChange}
      onScores={() => onScores(game?.id)}
    />
  );

  const averageToggle = <AverageToggle kind={averageKind} onChange={onAverageKindChange} />;

  if (!game) {
    return (
      <>
        <GroupHeader group={group} onOpenGroupSettings={onOpenGroupSettings} {...nav} />
        {historyBar}
        {failedMessage || (
          <GroupHistoryGrid
            group={group}
            history={history}
            range={range}
            averageKind={averageKind}
            averageToggle={averageToggle}
            today={today}
            onOpenGame={showGame}
          />
        )}
      </>
    );
  }

  return (
    <>
      {isDayOpen && (
        <GameDetail
          group={group}
          gameId={game.id}
          day={openDay}
          today={today}
          earliest={(history && firstDay(history)) ?? openDay}
          backLabel={`${game.name} history`}
          onDayChange={setOpenDay}
          onGameChange={showGame}
          onBack={() => setOpenDay(null)}
          onHistory={() => setOpenDay(null)}
        />
      )}
      <div hidden={isDayOpen}>
        <GameHistory
          key={game.id}
          group={group}
          game={game}
          history={history}
          range={range}
          averageKind={averageKind}
          averageToggle={averageToggle}
          today={today}
          historyBar={historyBar}
          failed={failedMessage}
          onShowAllTime={() => onRangeChange('all')}
          onOpenDay={showDay}
          onGameChange={showGame}
          onBack={() => showGame(undefined)}
        />
      </div>
    </>
  );
}
