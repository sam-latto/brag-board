import { useEffect, useRef } from 'react';
import { initial } from '../lib/initial';

interface Props {
  /** Whose profile button to point at. */
  myName: string;
  onClose: () => void;
}

/** After "Not now" on the Share menu card: where to find it later. It stays until it's closed. */
export function ShareMenuLater({ myName, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="later-title" onClose={onClose}>
      <div className="sheet-head">
        <h2 id="later-title">Set it up any time</h2>
      </div>
      <p className="sheet-lede">
        Tap <b>{initial(myName)}</b> at the top right to open your profile, then <b>Post from the Share menu</b>.
      </p>
      <button type="button" className="primary" onClick={() => dialog.current?.close()}>
        Got it
      </button>
    </dialog>
  );
}
