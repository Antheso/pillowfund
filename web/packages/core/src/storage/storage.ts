import type { CollectionName, Entities } from '../model/types.ts';

/** Anything storable: the only field storage itself looks at is `id`. */
export interface StoredRecord {
  readonly id: string;
}

/** What each collection holds. Domain entities for now; encrypted envelopes from step 8. */
export type Schema = { [K in CollectionName]: StoredRecord };

/**
 * One collection of records, keyed by `id`, for reading. Every change goes through
 * `Storage.write`.
 *
 * Deliberately just a key-value store: local data will be encrypted at rest, so the storage
 * can't index or filter on fields like dates or amounts. Queries load and filter in memory,
 * above this layer, which is fine for a personal budget's few thousand records.
 */
export interface Collection<T extends StoredRecord> {
  /** The record with this id, or `undefined`. */
  get(id: string): Promise<T | undefined>;
  /** Every record, in no particular order. */
  getAll(): Promise<T[]>;
}

/**
 * Saves and deletes across collections, applied together by `Storage.write`. The IDs saved
 * and deleted in one collection are expected not to overlap.
 */
export interface StorageChanges<S extends Schema = Entities> {
  save?: { [K in CollectionName]?: readonly S[K][] };
  remove?: { [K in CollectionName]?: readonly string[] };
}

/** Every collection `changes` saves to or deletes from. */
export function changedCollections(changes: StorageChanges<Schema>): CollectionName[] {
  // The keys of `save` and `remove` are collection names; Object.keys can't know that.
  const names = [...Object.keys(changes.save ?? {}), ...Object.keys(changes.remove ?? {})];
  return [...new Set(names as CollectionName[])];
}

/**
 * `records` of collection `name` after `changes` are written, as storage applies them: saved
 * records replace theirs in place or join at the end (the last copy wins if an id is saved
 * twice), then deleted ones leave. For keeping an in-memory copy, such as the app's query
 * cache, in step with storage without reading it back.
 */
export function applyChanges<T extends StoredRecord>(
  records: readonly T[],
  changes: StorageChanges<Schema>,
  name: CollectionName,
): T[] {
  // A write saves this collection's records, so they are T.
  const saved = new Map((changes.save?.[name] ?? []).map((record) => [record.id, record as T]));
  const removed = new Set(changes.remove?.[name] ?? []);
  const present = new Set(records.map((record) => record.id));
  return [
    ...records.map((record) => saved.get(record.id) ?? record),
    ...[...saved.values()].filter((record) => !present.has(record.id)),
  ].filter((record) => !removed.has(record.id));
}

/**
 * The write that undoes `changes`, worked out from the records as they are just before
 * `changes` is written (`recordsOf` gives a collection's records): a record it adds is
 * removed, and one it replaces or deletes is saved back as it was.
 */
export function inverseOf<S extends Schema>(
  changes: StorageChanges<S>,
  recordsOf: <K extends CollectionName>(name: K) => readonly S[K][],
): StorageChanges<S> {
  const save: Partial<Record<CollectionName, StoredRecord[]>> = {};
  const remove: Partial<Record<CollectionName, string[]>> = {};
  for (const name of changedCollections(changes)) {
    const before = new Map<string, StoredRecord>(
      recordsOf(name).map((record) => [record.id, record]),
    );
    const saved = new Set((changes.save?.[name] ?? []).map((record) => record.id));
    for (const id of new Set([...saved, ...(changes.remove?.[name] ?? [])])) {
      const previous = before.get(id);
      if (previous) (save[name] ??= []).push(previous);
      else if (saved.has(id)) (remove[name] ??= []).push(id);
    }
  }
  // Built per collection name, so each list holds that collection's records.
  return { save, remove } as StorageChanges<S>;
}

/**
 * Where records live on this device. `packages/core` only knows this interface; `apps/web`
 * provides IndexedDB (Dexie), tests use `MemoryStorage`, and the mobile app SQLite later.
 */
export interface Storage<S extends Schema = Entities> {
  collection<K extends CollectionName>(name: K): Collection<S[K]>;
  /**
   * The only way to change data: saves (inserting, or replacing the record with the same id)
   * and deletes (a missing id is ignored), applied together or not at all if any part fails.
   * One change to the data, one Undo.
   */
  write(changes: StorageChanges<S>): Promise<void>;
  /** Removes everything on this device: "also clear data" on logout, reset vault. */
  clear(): Promise<void>;
}
