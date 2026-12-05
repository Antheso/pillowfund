import type { Storage } from '@pillowfund/core';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { i18n } from './app/i18n';
import { routes } from './app/routes';
import { ToastProvider } from './components/toast/ToastProvider';
import { DataProvider } from './data/DataProvider';

export function App(props: { storage: Storage; queryClient: QueryClient }) {
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <I18nextProvider i18n={i18n}>
      <DataProvider storage={props.storage} queryClient={props.queryClient}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </DataProvider>
    </I18nextProvider>
  );
}

/** Shown instead of the app when local storage can't be opened. */
export function StorageUnavailable() {
  return (
    <main className="mx-auto max-w-md p-8 text-body">
      <p>{i18n.t('errors.storageUnavailable')}</p>
    </main>
  );
}
