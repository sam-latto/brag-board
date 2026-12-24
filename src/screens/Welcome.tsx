import { Chevron } from '../components/Icons';
interface Props {
  /** Shown when the person has no groups yet. */
  isFirstGroup: boolean;
  onCreate: () => void;
  onJoin: () => void;
  onBack?: () => void;
  /** Opens My games, for someone with no group. */
  onPlayAlone?: () => void;
}

/** Create a group or join one: two equal choices, since many people arrive with an invite. */
export function Welcome({ isFirstGroup, onCreate, onJoin, onBack, onPlayAlone }: Props) {
  return (
    <main className="app screen">
      <div className="screen-top">
        {onBack ? (
          <button type="button" className="back" onClick={onBack}>
            <Chevron dir="left" />
            Back
          </button>
        ) : (
          <span className="brand">Brag Board</span>
        )}
      </div>
      <h1 className="screen-title">{isFirstGroup ? 'Welcome!' : 'Create or join a group'}</h1>
      <p className="lede">
        {isFirstGroup
          ? 'Brag Board keeps your group’s daily game scores in one place. Start a group, or join your friends’.'
          : 'You can be in as many groups as you like.'}
      </p>
      <div className="choices">
        <button type="button" className="choice accent" onClick={onCreate}>
          <b>Create a group</b>
          <span>Name it, pick your games, and invite friends with a link.</span>
        </button>
        <button type="button" className="choice" onClick={onJoin}>
          <b>Join a group</b>
          <span>Got an invite link or code from a friend? Start here.</span>
        </button>
      </div>
      {onPlayAlone && (
        <div className="play-alone">
          <button type="button" className="textbtn" onClick={onPlayAlone}>
            Play on my own for now
          </button>
        </div>
      )}
    </main>
  );
}
