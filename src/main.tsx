import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './data/store';
import { clearIncomingShare, readIncomingShare } from './lib/incomingShare';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// A result shared from another app arrives in the address. Read it once, then
// remove it so a reload doesn't open it again.
const sharedText = readIncomingShare(window.location.search);
if (sharedText) clearIncomingShare();

createRoot(root).render(
  <StrictMode>
    <StoreProvider>
      <App initialShare={sharedText} />
    </StoreProvider>
  </StrictMode>,
);
