import type { ReactNode } from 'react';
import { Chevron } from './Icons';
import { usePhoneBack } from './usePhoneBack';

interface Props {
  /** Where it goes, or "Cancel". */
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

/** The button at the top left of a screen that goes back. The phone's own Back does the same. */
export function BackButton({ children, disabled = false, onClick }: Props) {
  usePhoneBack(() => {
    if (!disabled) onClick();
  });
  return (
    <button type="button" className="back" disabled={disabled} onClick={onClick}>
      <Chevron dir="left" />
      {children}
    </button>
  );
}
