import { useRef, useState } from 'react';
import { PostScoreSheet } from './components/PostScoreSheet';
import { allGames, myGroups } from './data/selectors';
import { useAppState } from './data/store';
import { readCopiedResult } from './lib/copiedResult';
import { localDay } from './lib/dates';
import { CreateGroup } from './screens/CreateGroup';
import { DisplayName } from './screens/DisplayName';
import { GameDetail } from './screens/GameDetail';
import { GroupGrid } from './screens/GroupGrid';
import { Invite } from './screens/Invite';
import { JoinGroup } from './screens/JoinGroup';
import { Profile } from './screens/Profile';
import { Welcome } from './screens/Welcome';

type View =
  | { screen: 'grid' }
  | { screen: 'game'; gameId: string }
  | { screen: 'choose' }
  | { screen: 'create' }
  | { screen: 'join'; code?: string }
  | { screen: 'invite'; groupId: string; justCreated?: boolean }
  | { screen: 'profile' }
  | { screen: 'edit-name' };

interface Props {
  /** A result shared into the app from another app, to pre-fill the post sheet. */
  initialShare?: string | null;
  /** An invite code from an invite link. */
  initialJoin?: string | null;
}

/** The signed-in app. Expects the store to be loaded. */
export function App({ initialShare = null, initialJoin = null }: Props) {
  const state = useAppState();
  const today = localDay();
  const groups = myGroups(state);
  const me = state.members.find((m) => m.id === state.currentMemberId);

  const [groupId, setGroupId] = useState(groups[0]?.id);
  const [day, setDay] = useState(today);
  const [view, setView] = useState<View>(initialJoin ? { screen: 'join', code: initialJoin } : { screen: 'grid' });
  const [postText, setPostText] = useState<string | null>(initialShare);

  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const toGrid = () => setView({ screen: 'grid' });
  const openGroup = (id: string) => {
    setGroupId(id);
    toGrid();
  };

  // On every phone, a result copied in the game fills the sheet straight away. It's the main
  // way to post on iPhone, which can't share into the app. While the clipboard is being read
  // (iPhone waits for its Paste button), more taps are ignored so prompts don't stack up.
  const readingClipboard = useRef(false);
  const startPost = async () => {
    if (readingClipboard.current) return;
    readingClipboard.current = true;
    try {
      setPostText(await readCopiedResult(allGames(state)));
    } finally {
      readingClipboard.current = false;
    }
  };

  // No profile yet (saving the name at sign-up failed): ask again before anything else.
  if (!me) return <DisplayName />;

  // With no groups there's no grid: Create or join takes its place.
  const screen = !group && view.screen === 'grid' ? 'choose' : view.screen;

  switch (screen) {
    case 'create':
      return (
        <CreateGroup
          onCancel={() => setView({ screen: 'choose' })}
          onCreated={(id) => {
            setGroupId(id);
            setView({ screen: 'invite', groupId: id, justCreated: true });
          }}
        />
      );
    case 'join':
      return (
        <JoinGroup
          initialCode={view.screen === 'join' ? view.code : undefined}
          myGroupIds={groups.map((g) => g.id)}
          onJoined={openGroup}
          onCancel={toGrid}
        />
      );
    case 'invite': {
      const inviteGroup = view.screen === 'invite' && groups.find((g) => g.id === view.groupId);
      if (!inviteGroup) break;
      return <Invite group={inviteGroup} justCreated={view.justCreated} onDone={() => openGroup(inviteGroup.id)} />;
    }
    case 'profile':
      return (
        <Profile
          backLabel={group?.name ?? 'Back'}
          onBack={toGrid}
          onEditName={() => setView({ screen: 'edit-name' })}
          onInvite={(id) => setView({ screen: 'invite', groupId: id })}
          onCreateOrJoin={() => setView({ screen: 'choose' })}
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
          onBack={group ? toGrid : undefined}
        />
      );
  }

  // Only reached with a group: without one, 'grid' became 'choose' above.
  if (!group) return null;

  return (
    <main className="app">
      {view.screen === 'game' ? (
        <GameDetail
          group={group}
          gameId={view.gameId}
          day={day}
          today={today}
          onDayChange={setDay}
          onGameChange={(gameId) => setView({ screen: 'game', gameId })}
          onBack={toGrid}
        />
      ) : (
        <GroupGrid
          group={group}
          day={day}
          today={today}
          onDayChange={setDay}
          onGroupChange={openGroup}
          onOpenGame={(gameId) => setView({ screen: 'game', gameId })}
          onOpenProfile={() => setView({ screen: 'profile' })}
          onInvite={() => setView({ screen: 'invite', groupId: group.id })}
          onCreateOrJoin={() => setView({ screen: 'choose' })}
          onPost={startPost}
        />
      )}
      {postText !== null && <PostScoreSheet initialText={postText} onClose={() => setPostText(null)} />}
    </main>
  );
}
