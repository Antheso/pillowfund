import { MemoryStorage, setUpVault, toIsoDate, type Storage } from '@pillowfund/core';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { i18n } from '@/app/i18n';
import { routes } from '@/app/routes';
import { ToastProvider } from '@/components/toast/ToastProvider';
import { DataProvider } from '@/data/DataProvider';
import { createQueryClient } from '@/data/queryClient';
import { preloadCollections } from '@/data/queries';
import { loadSampleData } from '@/sample/sampleData';

interface Options {
  /** Start from the sample records, as of today (fake the date to pin them). */
  sample?: boolean;
  /** Writes a test's own records after setup, before the app reads anything. */
  seed?: (storage: Storage) => Promise<void>;
}

/**
 * The whole app at `path`, in memory: a fresh vault in `MemoryStorage` (English, EUR) and a
 * memory router instead of the browser's address bar.
 */
export async function renderApp(path = '/', options: Options = {}) {
  const storage: Storage = new MemoryStorage();
  await setUpVault(storage, { locale: 'en', preferredLanguages: ['en-IE'] });
  if (options.sample) await loadSampleData(storage, toIsoDate(new Date()));
  await options.seed?.(storage);
  const queryClient = createQueryClient();
  await preloadCollections(queryClient, storage);

  const user = userEvent.setup();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  // Screens split into their own bundles load asynchronously: wait for the first one, so
  // tests can query it right away.
  if (!router.state.initialized) {
    await new Promise<void>((resolve) => {
      const unsubscribe = router.subscribe((state) => {
        if (state.initialized) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
  render(
    <I18nextProvider i18n={i18n}>
      <DataProvider storage={storage} queryClient={queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </DataProvider>
    </I18nextProvider>,
  );
  return { user, router, storage };
}
