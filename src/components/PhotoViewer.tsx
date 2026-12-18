import { useEffect, useRef } from 'react';

interface Props {
  url: string;
  label: string;
  onClose: () => void;
}

/** Shows a screenshot full screen. */
export function PhotoViewer({ url, label, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="viewer-dialog" aria-label={label} onClose={onClose}>
      <div className="viewer" onClick={onClose}>
        <img src={url} alt={label} />
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </dialog>
  );
}
