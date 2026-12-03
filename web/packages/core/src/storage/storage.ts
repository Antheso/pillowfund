import type { CollectionName, Entities } from '../model/types.ts';

/** Anything storable: the only field storage itself looks at is `id`. */
export interface StoredRecord {
  readonly id: string;
}

/** What each collection holds. Domain entities for now; encrypted envelopes from step 8. */
export type Schema = { [K in CollectionName]: StoredRecord };

/**
 * One collection of records, keyed by `id`.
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
  /** Inserts the record, or replaces the one with the same id. */
  put(record: T): Promise<void>;
  /** `put` for many records at once, all or nothing. */
  putMany(records: readonly T[]): Promise<void>;
  /** Removes the record; does nothing if it doesn't exist. */
  delete(id: string): Promise<void>;
}

/**
 * Where records live on this device. `packages/core` only knows this interface; `apps/web`
 * provides IndexedDB (Dexie), tests use `MemoryStorage`, and the mobile app SQLite later.
 */
export interface Storage<S extends Schema = Entities> {
  collection<K extends CollectionName>(name: K): Collection<S[K]>;
  /** Removes everything on this device: "also clear data" on logout, reset vault. */
  clear(): Promise<void>;
}
