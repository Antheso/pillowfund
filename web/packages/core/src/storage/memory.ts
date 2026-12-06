import type { CollectionName, Entities } from '../model/types.ts';
import type { Collection, Schema, Storage, StorageChanges, StoredRecord } from './storage.ts';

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
      putMany: (batch) => this.write({ save: { [name]: batch } }),
      delete: async (id) => {
        records.delete(id);
      },
      deleteMany: (ids) => this.write({ remove: { [name]: ids } }),
    };
  }

  async write(changes: StorageChanges<S>): Promise<void> {
    // Check everything before touching anything, so a bad record leaves the store as it was.
    const saves = Object.entries(changes.save ?? {}).map(([name, batch]) => {
      const copies = (batch as readonly StoredRecord[]).map(copy);
      if (copies.some((record) => typeof record.id !== 'string')) {
        throw new Error(`A record in ${name} has no id`);
      }
      return { records: this.#records(name as CollectionName), copies };
    });
    for (const { records, copies } of saves) {
      for (const record of copies) records.set(record.id, record);
    }
    for (const [name, ids] of Object.entries(changes.remove ?? {})) {
      const records = this.#records(name as CollectionName);
      for (const id of ids as readonly string[]) records.delete(id);
    }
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
