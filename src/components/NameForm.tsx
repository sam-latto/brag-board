import { useState, type ReactNode } from 'react';
import { Chevron } from './Icons';
import type { SaveResult } from '../data/store';
import { MAX_DISPLAY_NAME } from '../data/validation';

interface Props {
  title: string;
  lede: ReactNode;
  submitLabel: string;
  busyLabel: string;
  initialName?: string;
  /** "Step 2 of 2" after the add-to-home-screen step. */
  stepLabel?: string;
  /** Shown above the name field. */
  aboveField?: ReactNode;
  save: (name: string) => Promise<SaveResult>;
  onDone?: () => void;
  onCancel?: () => void;
}

/** The display-name page: used for signing up and for changing your name. */
export function NameForm({
  title,
  lede,
  submitLabel,
  busyLabel,
  initialName = '',
  stepLabel,
  aboveField,
  save,
  onDone,
  onCancel,
}: Props) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function submit() {
    setBusy(true);
    const saved = await save(trimmed);
    setBusy(false);
    if (saved.ok) onDone?.();
    else setError(saved.error);
  }

  return (
    <main className="app screen">
      <div className="screen-top">
        {onCancel ? (
          <button type="button" className="back" onClick={onCancel}>
            <Chevron dir="left" />
            Back
          </button>
        ) : (
          <span className="brand">Brag Board</span>
        )}
        {stepLabel && <span className="step-label">{stepLabel}</span>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed && !busy) void submit();
        }}
      >
        <h1 className="screen-title">{title}</h1>
        <p className="lede">{lede}</p>
        <div className="screen-body">
          {aboveField}
          <label className="field-label" htmlFor="display-name">
            Your name
            <span>
              {trimmed.length} / {MAX_DISPLAY_NAME}
            </span>
          </label>
          <input
            id="display-name"
            className="input"
            autoComplete="nickname"
            maxLength={MAX_DISPLAY_NAME}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="primary" disabled={!trimmed || busy}>
            {busy ? busyLabel : submitLabel}
          </button>
        </div>
      </form>
    </main>
  );
}
