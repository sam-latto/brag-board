import { useState } from 'react';
import { PostScoreSheet } from './components/PostScoreSheet';
import { myGroups } from './data/selectors';
import { useAppState } from './data/store';
import { localDay } from './lib/dates';
import { GameDetail } from './screens/GameDetail';
import { GroupGrid } from './screens/GroupGrid';

type View = { screen: 'grid' } | { screen: 'game'; gameId: string };

interface Props {
  /** A result shared into the app from another app, to pre-fill the post sheet. */
  initialShare?: string | null;
}

export function App({ initialShare = null }: Props) {
  const state = useAppState();
  const today = localDay();
  const groups = myGroups(state);

  const [groupId, setGroupId] = useState(groups[0]?.id);
  const [day, setDay] = useState(today);
  const [view, setView] = useState<View>({ screen: 'grid' });
  const [postText, setPostText] = useState<string | null>(initialShare);

  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  if (!group) return <main className="app">You’re not in any groups yet.</main>;

  return (
    <main className="app">
      {view.screen === 'grid' ? (
        <GroupGrid
          group={group}
          day={day}
          today={today}
          onDayChange={setDay}
          onGroupChange={(id) => {
            setGroupId(id);
            setView({ screen: 'grid' });
          }}
          onOpenGame={(gameId) => setView({ screen: 'game', gameId })}
          onPost={() => setPostText('')}
        />
      ) : (
        <GameDetail
          group={group}
          gameId={view.gameId}
          day={day}
          today={today}
          onDayChange={setDay}
          onGameChange={(gameId) => setView({ screen: 'game', gameId })}
          onBack={() => setView({ screen: 'grid' })}
        />
      )}
      {postText !== null && <PostScoreSheet initialText={postText} onClose={() => setPostText(null)} />}
    </main>
  );
}
