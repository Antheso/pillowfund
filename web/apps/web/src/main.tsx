import { setUpVault } from '@pillowfund/core';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, StorageUnavailable } from './App';
import { currentLocale } from './app/i18n';
import { createQueryClient } from './data/queryClient';
import { DexieStorage } from './data/dexieStorage';
import { preloadCollections } from './data/queries';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// Open the vault before the first render: set it up if it's new, then load it into the
// query cache, so every screen has its data from the very first frame.
let app: ReactNode;
try {
  const storage = new DexieStorage();
  const queryClient = createQueryClient();
  await setUpVault(storage, {
    locale: currentLocale(),
    preferredLanguages: navigator.languages,
  });
  await preloadCollections(queryClient, storage);
  app = <App storage={storage} queryClient={queryClient} />;
} catch {
  // IndexedDB can be blocked (some private windows, full disks). Nothing is logged: the
  // error could carry record contents.
  app = <StorageUnavailable />;
}

createRoot(root).render(<StrictMode>{app}</StrictMode>);
