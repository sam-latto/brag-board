// Carrying an invite into the iPhone or iPad home-screen app, so nobody has to go back to
// Safari for it (docs/design/add-to-home-screen.md, "Invites").
//
// The app can't see anything Safari stored, but its icon remembers an address. Normally that's the
// manifest's start_url ("/"). A manifest without one makes Safari use the page's own address, so
// while someone adds the icon, the page uses such a manifest and keeps ?join=… in its address.
//
// The icon then opens with that invite every time, for good, so the app uses it only once.
import { detectInstallContext, isIos } from './installContext';
import { clearJoinCode, normalizeInviteCode } from './inviteCode';

const MANIFEST = '/manifest.webmanifest';
/** The same as MANIFEST, but without a start_url (a test keeps them in step). */
const INVITE_MANIFEST = '/invite.webmanifest';

function setManifest(href: string) {
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', href);
}

/**
 * In iPhone or iPad Safari, makes an icon added from this page open with the invite. Call it as the
 * page starts: Safari may keep the first manifest it reads.
 */
export function putInviteInIcon(code: string): void {
  const invite = normalizeInviteCode(code);
  if (!invite || detectInstallContext() !== 'ios-safari') return;
  const url = new URL(window.location.href);
  url.searchParams.set('join', invite);
  window.history.replaceState(window.history.state, '', url);
  setManifest(INVITE_MANIFEST);
}

/** Past the "add to home screen" step: back to the usual icon, and an address that doesn't rejoin on reload. */
export function takeInviteOutOfIcon(): void {
  clearJoinCode();
  setManifest(MANIFEST);
}

const DONE_KEY = 'brag-board.icon-invite-done';

const isIconApp = () => isIos() && detectInstallContext() === 'standalone';

/** Whether this is the icon's own invite, already joined or turned down. */
export function iconInviteDone(code: string): boolean {
  const invite = normalizeInviteCode(code);
  if (!invite || !isIconApp()) return false;
  try {
    return localStorage.getItem(DONE_KEY) === invite;
  } catch {
    return false;
  }
}

/** They joined with the invite or turned it down, so the icon shouldn't bring it up again. */
export function finishIconInvite(code: string): void {
  const invite = normalizeInviteCode(code);
  if (!invite || !isIconApp()) return;
  try {
    localStorage.setItem(DONE_KEY, invite);
  } catch {
    // Storage refused: the Join screen shows again next time, and says they're already in.
  }
}
