import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from './data/auth';
import { clearIncomingShare, readIncomingShare } from './lib/incomingShare';
import { clearJoinCode, keepJoinCode, keptJoinCode, readJoinCode } from './lib/inviteCode';
import { listenForInstallPrompt } from './lib/installPrompt';
import { Root } from './Root';
import './styles.css';

listenForInstallPrompt();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// A shared result (?text=…) or an invite link (?join=…) arrives in the address.
// Read each once, then remove it so a reload doesn't open it again.
const sharedText = readIncomingShare(window.location.search);
if (sharedText) clearIncomingShare();
const linkCode = readJoinCode(window.location.search);
if (linkCode) {
  clearJoinCode();
  keepJoinCode(linkCode);
}
const joinCode = linkCode ?? keptJoinCode();

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <Root initialShare={sharedText} initialJoin={joinCode} />
    </AuthProvider>
  </StrictMode>,
);
