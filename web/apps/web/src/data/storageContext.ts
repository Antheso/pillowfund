import type { Storage } from '@pillowfund/core';
import { createContext, use } from 'react';

export const StorageContext = createContext<Storage | null>(null);

/** The vault's storage. Screens normally read through the hooks in `queries.ts` instead. */
export function useStorage(): Storage {
  const storage = use(StorageContext);
  if (!storage) throw new Error('useStorage needs a <DataProvider> above it');
  return storage;
}
