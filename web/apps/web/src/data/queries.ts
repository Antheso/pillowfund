import {
  collectionNames,
  SETTINGS_ID,
  type CollectionName,
  type Entities,
  type Settings,
  type Storage,
} from '@pillowfund/core';
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from '@tanstack/react-query';
import { useStorage } from './storageContext';

// The query cache holds each collection whole, under one key. Screens filter in memory: the
// design keeps storage a plain key-value store, since records will be encrypted at rest.
const collectionKey = (name: CollectionName) => ['collection', name] as const;

/**
 * Reads every collection into the cache before the first render, so screens never wait or
 * flash a loading state. A personal budget is a few thousand small records.
 */
export async function preloadCollections(queryClient: QueryClient, storage: Storage) {
  await Promise.all(
    collectionNames.map((name) =>
      // Returns cached data when there is some and fetches otherwise; with our default
      // `staleTime: Infinity`, cached data is always fresh. (Replaces the deprecated
      // `ensureQueryData`.)
      queryClient.query({
        queryKey: collectionKey(name),
        queryFn: () => storage.collection(name).getAll(),
      }),
    ),
  );
}

/**
 * Every record in a collection; the component re-renders when it changes. Suspends (React
 * Suspense) only if the data isn't cached yet, which `preloadCollections` prevents.
 */
export function useCollection<K extends CollectionName>(name: K): Entities[K][] {
  const storage = useStorage();
  return useSuspenseQuery({
    queryKey: collectionKey(name),
    queryFn: () => storage.collection(name).getAll(),
  }).data;
}

/** The settings record. `setUpVault` creates it before the app first renders. */
export function useSettings(): Settings {
  const settings = useCollection('settings').find((record) => record.id === SETTINGS_ID);
  if (!settings) throw new Error('Settings are missing: setUpVault runs before the app renders');
  return settings;
}

/** Saves records (inserting or replacing by `id`), then refreshes every screen reading them. */
export function useSaveRecords<K extends CollectionName>(name: K) {
  const storage = useStorage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (records: readonly Entities[K][]) => storage.collection(name).putMany(records),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: collectionKey(name) }),
  });
}

/**
 * Deletes records by `id`, then refreshes every screen reading them. (With sync in build
 * step 10, deletes become tombstones so other devices learn about them.)
 */
export function useDeleteRecords<K extends CollectionName>(name: K) {
  const storage = useStorage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: readonly string[]) => {
      const collection = storage.collection(name);
      await Promise.all(ids.map((id) => collection.delete(id)));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: collectionKey(name) }),
  });
}
