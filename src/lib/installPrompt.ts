// Android Chrome offers its own install box through a `beforeinstallprompt`
// event, which fires once, early. Catch it at startup and keep it for the
// "Install Brag Board" button.
import { useSyncExternalStore } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  /** Chrome's install box can be opened. */
  canPrompt: boolean;
  /** The app was just installed. */
  installed: boolean;
}

let listening = false;
let deferred: BeforeInstallPromptEvent | null = null;
let state: InstallState = { canPrompt: false, installed: false };
const listeners = new Set<() => void>();

function update(next: InstallState) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Call once at startup, before rendering. */
export function listenForInstallPrompt(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // Show our own button instead of Chrome's mini bar.
    deferred = event as BeforeInstallPromptEvent;
    update({ ...state, canPrompt: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    update({ canPrompt: false, installed: true });
  });
}

/**
 * Opens Chrome's install box. Afterwards the button goes away either way (each
 * event works once); `appinstalled` reports success, and the written steps stay.
 */
export async function promptInstall(): Promise<void> {
  if (!deferred) return;
  const event = deferred;
  deferred = null;
  update({ ...state, canPrompt: false });
  try {
    await event.prompt();
  } catch {
    // Chrome refused to show it: the written steps are still there.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInstallPrompt(): InstallState {
  return useSyncExternalStore(subscribe, () => state);
}
