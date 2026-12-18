import { useState, type ChangeEvent, type ReactNode } from 'react';
import { prepareScreenshot, SCREENSHOT_ERROR_TEXT } from '../lib/images';

interface Props {
  className: string;
  children: ReactNode;
  /** Called with the checked image, re-encoded without its metadata. */
  onPicked: (screenshot: Blob) => void;
}

/** A button that picks a screenshot, checks it and strips its metadata. */
export function ScreenshotInput({ className, children, onPicked }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const prepared = await prepareScreenshot(file);
    if (!prepared.ok) {
      setError(SCREENSHOT_ERROR_TEXT[prepared.error]);
      return;
    }
    setError(null);
    onPicked(prepared.blob);
  }

  return (
    <>
      <label className={className}>
        {children}
        <input type="file" accept="image/*" onChange={handleChange} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
