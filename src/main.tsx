import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './data/auth';
import { countCrashes } from './data/usage';
import { clearIncomingShare, readIncomingShare } from './lib/incomingShare';
import { clearJoinCode, keepJoinCode, keptJoinCode, readJoinCode } from './lib/inviteCode';
import { iconInviteDone, putInviteInIcon } from './lib/iconInvite';
import { listenForInstallPrompt } from './lib/installPrompt';
import { startPhoneBack } from './lib/phoneBack';
import { Root } from './Root';
import './styles.css';

countCrashes();
listenForInstallPrompt();
startPhoneBack();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// A shared result (?text=…) or an invite link (?join=…) arrives in the address.
// Read each once, then remove it so a reload doesn't open it again. (putInviteInIcon puts an
// invite back while iPhone or iPad Safari shows the "add to home screen" step.)
const sharedText = readIncomingShare(window.location.search);
if (sharedText) clearIncomingShare();
const linkCode = readJoinCode(window.location.search);
if (linkCode) clearJoinCode();
// A home-screen icon made from an invite opens with it every time: use it only once.
const newCode = linkCode && !iconInviteDone(linkCode) ? linkCode : null;
if (newCode) keepJoinCode(newCode);
const joinCode = newCode ?? keptJoinCode();
if (joinCode) putInviteInIcon(joinCode);

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <Root initialShare={sharedText} initialJoin={joinCode} />
    </AuthProvider>
  </StrictMode>,
);
