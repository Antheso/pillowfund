import {
  collectionNames,
  SETTINGS_ID,
  type CollectionName,
  type Entities,
  type Settings,
  type Storage,
  type StorageChanges,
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

export interface RecordWriter {
  save<K extends CollectionName>(name: K, records: readonly Entities[K][]): Promise<void>;
  remove(name: CollectionName, ids: readonly string[]): Promise<void>;
  /** Saves and deletes across collections, all or nothing. */
  write(changes: StorageChanges): Promise<void>;
}

/**
 * Saves and deletes, then refreshes every screen reading the collection. Works outside the
 * component lifecycle: Undo in a toast runs after the editor or wizard that made the change
 * has closed. `refetchType: 'all'` refreshes collections no screen is showing right now too,
 * since the cache is where every screen reads from.
 */
export function useRecordWriter(): RecordWriter {
  const storage = useStorage();
  const queryClient = useQueryClient();
  const refresh = (name: CollectionName) =>
    queryClient.invalidateQueries({ queryKey: collectionKey(name), refetchType: 'all' });
  return {
    async save(name, records) {
      await storage.collection(name).putMany(records);
      await refresh(name);
    },
    async remove(name, ids) {
      await storage.collection(name).deleteMany(ids);
      await refresh(name);
    },
    async write(changes) {
      await storage.write(changes);
      // The keys of `save` and `remove` are collection names; Object.keys can't know that.
      const names = [...Object.keys(changes.save ?? {}), ...Object.keys(changes.remove ?? {})];
      await Promise.all([...new Set(names as CollectionName[])].map(refresh));
    },
  };
}

/** Saves records (inserting or replacing by `id`), as a mutation with pending state. */
export function useSaveRecords<K extends CollectionName>(name: K) {
  const writer = useRecordWriter();
  return useMutation({
    mutationFn: (records: readonly Entities[K][]) => writer.save(name, records),
  });
}

/** Saves and deletes across collections, all or nothing, as a mutation with pending state. */
export function useWriteChanges() {
  const writer = useRecordWriter();
  return useMutation({ mutationFn: (changes: StorageChanges) => writer.write(changes) });
}

/**
 * Deletes records by `id`, as a mutation with pending state. (With sync in build step 10,
 * deletes become tombstones so other devices learn about them.)
 */
export function useDeleteRecords<K extends CollectionName>(name: K) {
  const writer = useRecordWriter();
  return useMutation({
    mutationFn: (ids: readonly string[]) => writer.remove(name, ids),
  });
}
