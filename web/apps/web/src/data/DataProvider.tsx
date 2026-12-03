import type { Storage } from '@pillowfund/core';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { StorageContext } from './storageContext';

/** Makes the vault's storage and the query cache available to every screen. */
export function DataProvider(props: {
  storage: Storage;
  queryClient: QueryClient;
  children: ReactNode;
}) {
  return (
    <StorageContext value={props.storage}>
      <QueryClientProvider client={props.queryClient}>{props.children}</QueryClientProvider>
    </StorageContext>
  );
}
