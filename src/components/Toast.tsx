import { useEffect } from 'react';

export interface ToastMessage {
  message: string;
  undo?: () => void;
}

const TOAST_MS = 6000;

interface Props {
  toast: ToastMessage | null;
  onDone: () => void;
}

/** A short message at the bottom of the page, with an optional Undo. It goes after a few seconds. */
export function Toast({ toast, onDone }: Props) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, onDone]);

  return (
    <div className="toast-slot" role="status">
      {toast && (
        <div className="toast">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                onDone();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
