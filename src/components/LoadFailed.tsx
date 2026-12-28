interface Props {
  /** What didn't load, e.g. "the history". */
  what: string;
  onRetry: () => void;
}

/** Takes the place of something that didn't load, with a way to try again. */
export function LoadFailed({ what, onRetry }: Props) {
  return (
    <div className="history-message" role="alert">
      <h2>Couldn’t load {what}</h2>
      <p>Check your connection and try again.</p>
      <button type="button" className="secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
