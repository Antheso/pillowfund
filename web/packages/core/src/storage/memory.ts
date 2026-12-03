import type { CollectionName, Entities } from '../model/types.ts';
import type { Collection, Schema, Storage, StoredRecord } from './storage.ts';

/**
 * Storage in plain memory: for tests, and anywhere nothing should persist. Records are
 * copied on the way in and out, like a real database, so callers can't mutate stored data.
 */
export class MemoryStorage<S extends Schema = Entities> implements Storage<S> {
  readonly #collections = new Map<CollectionName, Map<string, StoredRecord>>();

  collection<K extends CollectionName>(name: K): Collection<S[K]> {
    const records = this.#records(name);
    return {
      get: async (id) => {
        const record = records.get(id);
        return record === undefined ? undefined : (copy(record) as S[K]);
      },
      getAll: async () => [...records.values()].map((record) => copy(record) as S[K]),
      put: async (record) => {
        records.set(record.id, copy(record));
      },
      putMany: async (batch) => {
        for (const record of batch) records.set(record.id, copy(record));
      },
      delete: async (id) => {
        records.delete(id);
      },
    };
  }

  async clear(): Promise<void> {
    this.#collections.clear();
  }

  #records(name: CollectionName): Map<string, StoredRecord> {
    let records = this.#collections.get(name);
    if (!records) {
      records = new Map();
      this.#collections.set(name, records);
    }
    return records;
  }
}

/** A deep copy of plain data: objects, arrays, primitives and byte arrays (ciphertext). */
function copy<T>(value: T): T {
  if (value instanceof Uint8Array) return value.slice() as T;
  if (Array.isArray(value)) return value.map(copy) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, copy(inner)])) as T;
  }
  return value;
}
