// The browser's history itself. What Back does in the app is in App.phoneBack.test.tsx.
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { putInviteInIcon } from './iconInvite';
import { clearIncomingShare } from './incomingShare';
import { clearJoinCode } from './inviteCode';
import { addBackLayer, addScreensUnder, startPhoneBack } from './phoneBack';

vi.mock('./installContext', async (importActual) => ({
  ...(await importActual<typeof import('./installContext')>()),
  detectInstallContext: () => 'ios-safari',
}));

const depth = () => (window.history.state as { backDepth?: number } | null)?.backDepth ?? 0;
const settledAt = (expected: number) => vi.waitFor(() => expect(depth()).toBe(expected));

beforeAll(startPhoneBack);
afterEach(() => settledAt(0));

it('doesn’t count screens underneath once nothing is showing over the board', async () => {
  // As when a group vanishes while someone is on its Add games screen.
  const removeUnder = addScreensUnder(1);
  const removeLayer = addBackLayer(() => {});
  await settledAt(2);
  removeLayer();
  await settledAt(0);

  // Opening something from there, then going back, still ends on the board.
  const closed = vi.fn();
  const removeSheet = addBackLayer(() => {
    closed();
    removeSheet();
  });
  await settledAt(2);
  window.history.back();
  await settledAt(0);
  expect(closed).toHaveBeenCalledTimes(1);
  removeUnder();
});

it.each([
  ['an invite link', clearJoinCode],
  ['a shared result', clearIncomingShare],
  ['the invite put in for the home-screen icon', () => putInviteInIcon('B00K-C1VB-2026')],
])('keeps count of the screens when changing the address for %s', async (_, changeAddress) => {
  const remove = addBackLayer(() => {});
  await settledAt(1);
  changeAddress();
  expect(window.history.state).toEqual({ backDepth: 1 });
  remove();
});
