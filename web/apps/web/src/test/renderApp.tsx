import { MemoryStorage, setUpVault, toIsoDate, type Storage } from '@pillowfund/core';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { i18n } from '@/app/i18n';
import { routes } from '@/app/routes';
import { DataProvider } from '@/data/DataProvider';
import { createQueryClient } from '@/data/queryClient';
import { preloadCollections } from '@/data/queries';
import { loadSampleData } from '@/sample/sampleData';

interface Options {
  /** Start from the sample records, as of today (fake the date to pin them). */
  sample?: boolean;
}

/**
 * The whole app at `path`, in memory: a fresh vault in `MemoryStorage` (English, EUR) and a
 * memory router instead of the browser's address bar.
 */
export async function renderApp(path = '/', options: Options = {}) {
  const storage: Storage = new MemoryStorage();
  await setUpVault(storage, { locale: 'en', preferredLanguages: ['en-IE'] });
  if (options.sample) await loadSampleData(storage, toIsoDate(new Date()));
  const queryClient = createQueryClient();
  await preloadCollections(queryClient, storage);

  const user = userEvent.setup();
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <I18nextProvider i18n={i18n}>
      <DataProvider storage={storage} queryClient={queryClient}>
        <RouterProvider router={router} />
      </DataProvider>
    </I18nextProvider>,
  );
  return { user, router, storage };
}
