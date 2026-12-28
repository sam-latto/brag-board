interface Props {
  /** They started setting up but haven't finished. */
  isUnfinished: boolean;
  onSetUp: () => void;
  onNotNow: () => void;
}

/** At the top of a board: offers to set up posting from the iPhone Share menu (docs/design/shortcut-card.md). */
export function ShareMenuCard({ isUnfinished, onSetUp, onNotNow }: Props) {
  return (
    <aside className="share-card" aria-label="Post from the Share menu">
      <p>{isUnfinished ? 'Finish setting up the Share menu' : 'Post from a game’s Share menu'}</p>
      <button type="button" className="secondary" onClick={onSetUp}>
        {isUnfinished ? 'Finish' : 'Set it up'}
      </button>
      <button type="button" className="textbtn" onClick={onNotNow}>
        Not now
      </button>
    </aside>
  );
}
