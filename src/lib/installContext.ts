// Where Brag Board is running, to decide whether to ask people to add it to
// their home screen first (see docs/design/add-to-home-screen.md).

export type InstallContext =
  /** Opened from the home-screen icon: nothing to ask. */
  | 'standalone'
  /** iPhone or iPad Safari: can add to the home screen. */
  | 'ios-safari'
  /** iPhone or iPad in Chrome, Edge, Firefox or an app's built-in browser: open in Safari first. */
  | 'ios-other'
  | 'android'
  /** A computer: no step. */
  | 'desktop';

export interface Device {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  standalone: boolean;
}

const OTHER_IOS_BROWSERS = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Snapchat|Line\/|Twitter|LinkedInApp/;

/** An iPhone or iPad, in any browser or the home-screen app. */
export function isIos(device: Device = currentDevice()): boolean {
  return /iPhone|iPod/.test(device.userAgent) || isIpad(device);
}

/** An iPad, where Safari's Share button is at the top. */
export function isIpad(device: Device = currentDevice()): boolean {
  // iPads usually report themselves as Macs, but Macs have no touch screen.
  return /iPad/.test(device.userAgent) || (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
}

export function detectInstallContext(device: Device = currentDevice()): InstallContext {
  if (device.standalone) return 'standalone';
  if (isIos(device)) return OTHER_IOS_BROWSERS.test(device.userAgent) ? 'ios-other' : 'ios-safari';
  if (/Android/.test(device.userAgent)) return 'android';
  return 'desktop';
}

function currentDevice(): Device {
  const standaloneMedia =
    typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: standaloneMedia || iosStandalone,
  };
}

/** A phone browser: show the "add to home screen" step before sign-up. */
/** A phone browser, where the "add to home screen" step shows before sign-up. */
export type PhoneBrowser = Extract<InstallContext, 'ios-safari' | 'ios-other' | 'android'>;

export const asksToInstall = (context: InstallContext): context is PhoneBrowser =>
  context === 'ios-safari' || context === 'ios-other' || context === 'android';

/**
 * Where the name step offers "Paste invite": the home-screen app, in case its icon
 * didn't bring the invite (see iconInvite.ts), and Android, as a fallback.
 */
export const offersPasteInvite = (context: InstallContext) => context === 'standalone' || context === 'android';

const SKIPPED_KEY = 'brag-board.install-step-skipped';

/** Whether this browser already chose "Continue in the browser". */
export function installStepSkipped(): boolean {
  try {
    return localStorage.getItem(SKIPPED_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberInstallStepSkipped(): void {
  try {
    localStorage.setItem(SKIPPED_KEY, '1');
  } catch {
    // Private browsing can refuse storage; the step just shows again next time.
  }
}
