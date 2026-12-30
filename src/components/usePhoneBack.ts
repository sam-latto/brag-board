import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { addBackLayer, addScreensUnder } from '../lib/phoneBack';

/** The phone's Back button or swipe calls `goBack` while this is showing and `isActive`. */
export function usePhoneBack(goBack: () => void, isActive = true) {
  const latest = useRef(goBack);
  useLayoutEffect(() => {
    latest.current = goBack;
  });
  useLayoutEffect(() => (isActive ? addBackLayer(() => latest.current()) : undefined), [isActive]);
}

/** For a screen that took others' place: how many of them Back still goes through after it. */
export function useScreensUnder(count: number) {
  useLayoutEffect(() => (count > 0 ? addScreensUnder(count) : undefined), [count]);
}

/** A sheet or viewer that opens as soon as it's rendered. Escape or the phone's Back closes it, unless `isLocked`. */
export function useOpenDialog(isLocked = false): RefObject<HTMLDialogElement | null> {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  // Escape, and on Android Back too, sends the sheet a cancel event before closing it.
  useEffect(() => {
    const sheet = dialog.current;
    if (!isLocked || !sheet) return;
    const stayOpen = (e: Event) => e.preventDefault();
    sheet.addEventListener('cancel', stayOpen);
    return () => sheet.removeEventListener('cancel', stayOpen);
  }, [isLocked]);
  usePhoneBack(() => {
    if (!isLocked) dialog.current?.close();
  });
  return dialog;
}
