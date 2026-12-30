import { useRef, useState, type ReactNode } from 'react';
import type { BoardNav } from './components/BoardHeader';
import { PostScoreSheet, type PostDraft } from './components/PostScoreSheet';
import { ShareMenuCard } from './components/ShareMenuCard';
import { ShareMenuLater } from './components/ShareMenuLater';
import { useShareMenuOffer } from './components/useShareMenuOffer';
import { useScreensUnder } from './components/usePhoneBack';
import type { AverageKind, HistoryRange } from './data/history';
import { myGames, myGroups, postableGames } from './data/selectors';
import { useAppState } from './data/store';
import type { GameDefinition } from './games/types';
import { readCopiedResult } from './lib/copiedResult';
import { localDay } from './lib/dates';
import { canUseShareMenu } from './lib/shareMenu';
import { AddGames } from './screens/AddGames';
import { AddMyGame } from './screens/AddMyGame';
import { CreateGroup } from './screens/CreateGroup';
import { DisplayName } from './screens/DisplayName';
import { GameDetail } from './screens/GameDetail';
import { GroupGrid } from './screens/GroupGrid';
import { GroupSettings } from './screens/GroupSettings';
import { History } from './screens/History';
import { JoinGroup } from './screens/JoinGroup';
import { MyGameDetail } from './screens/MyGameDetail';
import { MyGames } from './screens/MyGames';
import { Profile } from './screens/Profile';
import { ShareMenuSetup } from './screens/ShareMenuSetup';
import { Welcome } from './screens/Welcome';

type View =
  /** The group's board, or My games. After adding a game to My games: the result pasted to add it. After removing one: that game, to offer Undo. */
  | { screen: 'grid'; pastedSample?: string; removedGame?: GameDefinition }
  | { screen: 'game'; gameId: string }
  /** The group's history, or one game's. */
  | { screen: 'history'; gameId?: string }
  /** A game's page in My games. */
  | { screen: 'my-game'; gameId: string }
  | { screen: 'choose' }
  | { screen: 'create' }
  | { screen: 'join'; code?: string }
  | { screen: 'group-settings'; groupId: string; justCreated?: boolean }
  | { screen: 'profile'; focusGameId?: string }
  | { screen: 'edit-name' }
  /** Setting up the Shortcut, and where to go back to. */
  | { screen: 'share-menu'; from: View }
  | { screen: 'add-games'; groupId: string }
  | { screen: 'add-my-game' };

/** How many screens deep one that Back returns to is. The board and My games are 0. */
function screensAt(view: View, hasBoard: boolean): number {
  if (view.screen === 'grid') return 0;
  // A game's history is on top of its group's.
  const isGameHistory = view.screen === 'history' && view.gameId !== undefined;
  return (isGameHistory ? 2 : 1) + screensUnder(view, hasBoard, false);
}

/**
 * How many screens the phone's Back still goes through after this one, before the board or My games.
 * `isPosting`: a score is waiting in the post sheet, which opens again on the way back.
 */
function screensUnder(view: View, hasBoard: boolean, isPosting: boolean): number {
  switch (view.screen) {
    case 'create':
      return hasBoard ? 1 : 0;
    case 'edit-name':
    case 'add-games':
      return 1;
    case 'share-menu':
      return screensAt(view.from, hasBoard) + (isPosting ? 1 : 0);
    default:
      return 0;
  }
}

interface Props {
  /** A result shared into the app from another app, to pre-fill the post sheet. */
  initialShare?: string | null;
  /** An invite code from an invite link. */
  initialJoin?: string | null;
  /** They joined with that invite, or turned it down. */
  onInviteDone?: () => void;
}

interface PostStart extends PostDraft {
  /** It came from another app's Share menu. */
  wasShared?: boolean;
  /** A copied result being read: '' if there's none or the person didn't allow it. */
  copied?: Promise<string>;
}

/** The signed-in app. Expects the store to be loaded. */
export function App({ initialShare = null, initialJoin = null, onInviteDone }: Props) {
  const state = useAppState();
  const today = localDay();
  const groups = myGroups(state);
  const me = state.members.find((m) => m.id === state.currentMemberId);

  const [groupId, setGroupId] = useState(groups[0]?.id);
  // My games instead of a group's board. The app opens on a group's board, if there is one. With no
  // group it opens on Welcome, unless a result was shared in: that needs a page to post from.
  const [onMyGames, setOnMyGames] = useState(initialShare !== null && groups.length === 0);
  const [newGameId, setNewGameId] = useState<string>();
  const [day, setDay] = useState(today);
  // Which days the history covers: kept until the app is closed.
  const [historyRange, setHistoryRange] = useState<HistoryRange>('all');
  const [averageKind, setAverageKind] = useState<AverageKind>('place');
  const [view, setView] = useState<View>(initialJoin ? { screen: 'join', code: initialJoin } : { screen: 'grid' });
  // The post sheet, when open: a shared result, or a copied one still being read.
  const [post, setPost] = useState<PostStart | null>(
    initialShare === null ? null : { text: initialShare, wasShared: true },
  );

  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const toGrid = () => setView({ screen: 'grid' });
  const openGroup = (id: string) => {
    setGroupId(id);
    setOnMyGames(false);
    toGrid();
  };
  const openMyGames = () => {
    setOnMyGames(true);
    toGrid();
  };

  // Refs, not state, so even taps that land before the sheet renders are caught.
  // While the sheet is open, more taps are ignored.
  const sheetOpen = useRef(post !== null);
  // While iPhone's Paste button is still up (even if the sheet was closed), don't ask again.
  const readingClipboard = useRef(false);

  // On every phone, a result copied in the game fills the sheet; it's the main way to post on
  // iPhone, which can't share into the app. The sheet opens at once, and the result fills in when
  // iPhone's Paste button is tapped. The read starts here, in the tap, as browsers require.
  const startPost = () => {
    if (sheetOpen.current) return;
    sheetOpen.current = true;
    let copied: Promise<string> | undefined;
    if (!readingClipboard.current) {
      readingClipboard.current = true;
      copied = readCopiedResult(postableGames(state)).finally(() => (readingClipboard.current = false));
    }
    setPost({ text: '', copied });
  };
  const closePost = () => {
    sheetOpen.current = false;
    setPost(null);
  };

  // Posting from the iPhone Share menu, through the "Add to Brag Board" Shortcut. Back from its
  // page goes to where they were, without a board's one-time messages.
  const shareMenu = useShareMenuOffer();
  const [showLater, setShowLater] = useState(false);
  const page = useRef<HTMLElement>(null);
  const setUpShareMenu = () =>
    setView({ screen: 'share-menu', from: view.screen === 'grid' ? { screen: 'grid' } : view });

  useScreensUnder(screensUnder(view, group !== undefined || onMyGames, post !== null));

  // No profile yet (saving the name at sign-up failed): ask again before anything else.
  if (!me) return <DisplayName />;

  // With no groups there's no board: Create or join takes its place, until they choose My games.
  const screen = !group && !onMyGames && view.screen === 'grid' ? 'choose' : view.screen;

  const boardName = onMyGames ? 'My games' : (group?.name ?? 'Back');

  switch (screen) {
    case 'create':
      return (
        <CreateGroup
          onCancel={() => setView({ screen: 'choose' })}
          onCreated={(id) => {
            setGroupId(id);
            setView({ screen: 'group-settings', groupId: id, justCreated: true });
          }}
        />
      );
    case 'join': {
      const code = view.screen === 'join' ? view.code : undefined;
      // Joining by hand says nothing about an invite they were sent.
      const finishInvite = () => {
        if (code) onInviteDone?.();
      };
      return (
        <JoinGroup
          initialCode={code}
          myGroupIds={groups.map((g) => g.id)}
          onJoined={(id) => {
            finishInvite();
            openGroup(id);
          }}
          onCancel={(lookUpFailed) => {
            if (!lookUpFailed) finishInvite();
            toGrid();
          }}
        />
      );
    }
    case 'group-settings': {
      const settingsGroup = view.screen === 'group-settings' && groups.find((g) => g.id === view.groupId);
      if (!settingsGroup) break;
      return (
        <GroupSettings
          group={settingsGroup}
          justCreated={view.justCreated}
          onDone={() => openGroup(settingsGroup.id)}
          onAddGames={() => setView({ screen: 'add-games', groupId: settingsGroup.id })}
          onLeft={toGrid}
        />
      );
    }
    case 'profile':
      return (
        <Profile
          backLabel={boardName}
          onBack={toGrid}
          onEditName={() => setView({ screen: 'edit-name' })}
          onOpenGroupSettings={(id) => setView({ screen: 'group-settings', groupId: id })}
          onCreateOrJoin={() => setView({ screen: 'choose' })}
          onShareMenu={canUseShareMenu() ? setUpShareMenu : undefined}
          focusGameId={view.screen === 'profile' ? view.focusGameId : undefined}
        />
      );
    case 'add-games': {
      const addTo = view.screen === 'add-games' && groups.find((g) => g.id === view.groupId);
      if (!addTo) break;
      return (
        <AddGames
          groupId={addTo.id}
          onDone={() => openGroup(addTo.id)}
          onCancel={() => setView({ screen: 'group-settings', groupId: addTo.id })}
        />
      );
    }
    case 'add-my-game':
      return (
        <AddMyGame
          onCancel={openMyGames}
          onAdded={(gameId, pastedSample) => {
            setNewGameId(gameId);
            setView({ screen: 'grid', pastedSample });
          }}
        />
      );
    case 'share-menu':
      if (view.screen !== 'share-menu') break;
      return (
        <ShareMenuSetup
          // From the post sheet, the score waits in `post`, and the sheet opens again on the way back.
          backLabel={post ? 'Your score' : view.from.screen === 'profile' ? 'Profile' : boardName}
          onBack={() => setView(view.from)}
        />
      );
    case 'edit-name':
      return (
        <DisplayName
          initialName={me.name}
          title="Change your display name"
          onDone={() => setView({ screen: 'profile' })}
          onCancel={() => setView({ screen: 'profile' })}
        />
      );
    case 'choose':
      return (
        <Welcome
          isFirstGroup={!group}
          onCreate={() => setView({ screen: 'create' })}
          onJoin={() => setView({ screen: 'join' })}
          onBack={group || onMyGames ? toGrid : undefined}
          onPlayAlone={group || onMyGames ? undefined : openMyGames}
        />
      );
  }

  const openGame = (gameId: string) => setView({ screen: 'game', gameId });
  const nav: BoardNav = {
    onGroupChange: openGroup,
    onOpenMyGames: openMyGames,
    onOpenProfile: (focusGameId) => setView({ screen: 'profile', focusGameId }),
    onCreateOrJoin: () => setView({ screen: 'choose' }),
    onPost: startPost,
  };

  const setupCard = shareMenu.showCard && (
    <ShareMenuCard
      isUnfinished={shareMenu.isUnfinished}
      onSetUp={setUpShareMenu}
      onNotNow={() => {
        shareMenu.notNow();
        setShowLater(true);
      }}
    />
  );

  const removedGame = view.screen === 'grid' ? view.removedGame : undefined;
  let board: ReactNode = null;
  if (onMyGames) {
    board =
      view.screen === 'my-game' && myGames(state).some((g) => g.id === view.gameId) ? (
        <MyGameDetail
          gameId={view.gameId}
          today={today}
          onBack={toGrid}
          onPost={startPost}
          // Unless they've moved on while it saved.
          onRemoved={(game) =>
            setView((v) => (v.screen === 'my-game' && v.gameId === game.id ? { screen: 'grid', removedGame: game } : v))
          }
        />
      ) : (
        <MyGames
          // A fresh page once a game is removed, so its message shows.
          key={removedGame?.id}
          today={today}
          newGameId={newGameId}
          pastedSample={view.screen === 'grid' ? view.pastedSample : undefined}
          removedGame={removedGame}
          setupCard={setupCard}
          onOpenGame={(gameId) => setView({ screen: 'my-game', gameId })}
          onAddGame={() => setView({ screen: 'add-my-game' })}
          {...nav}
        />
      );
  } else if (group) {
    const openGroupSettings = () => setView({ screen: 'group-settings', groupId: group.id });
    board =
      view.screen === 'history' ? (
        <History
          key={group.id}
          group={group}
          today={today}
          range={historyRange}
          onRangeChange={setHistoryRange}
          averageKind={averageKind}
          onAverageKindChange={setAverageKind}
          initialGameId={view.gameId}
          onScores={(gameId) => (gameId ? openGame(gameId) : toGrid())}
          onOpenGroupSettings={openGroupSettings}
          {...nav}
        />
      ) : view.screen === 'game' ? (
        <GameDetail
          group={group}
          gameId={view.gameId}
          day={day}
          today={today}
          onDayChange={setDay}
          backLabel={group.name}
          onGameChange={openGame}
          onBack={toGrid}
          onHistory={() => setView({ screen: 'history', gameId: view.gameId })}
        />
      ) : (
        <GroupGrid
          group={group}
          day={day}
          today={today}
          setupCard={setupCard}
          // One card at a time, and none in place of the one just closed.
          allowIdeas={!shareMenu.showCard && !shareMenu.declined}
          onDayChange={setDay}
          onOpenGame={openGame}
          onOpenGroupSettings={openGroupSettings}
          onOpenHistory={() => setView({ screen: 'history' })}
          {...nav}
        />
      );
  }

  return (
    <main className="app" ref={page}>
      {board}
      {post && (
        <PostScoreSheet
          initialText={post.text}
          initialScreenshot={post.screenshot}
          wasShared={post.wasShared}
          copiedResult={post.copied}
          shareMenuHint={
            shareMenu.showHint
              ? {
                  isUnfinished: shareMenu.isUnfinished,
                  onSetUp: (draft) => {
                    setPost(draft);
                    setUpShareMenu();
                  },
                  onNotNow: shareMenu.notNow,
                }
              : undefined
          }
          onClose={closePost}
        />
      )}
      {showLater && (
        <ShareMenuLater
          myName={me.name}
          onClose={() => {
            setShowLater(false);
            // The button that opened it is gone, so focus goes to the board's name.
            page.current?.querySelector<HTMLElement>('.switcher > summary')?.focus();
          }}
        />
      )}
    </main>
  );
}
