import {
  collectionNames,
  type Collection,
  type CollectionName,
  type Entities,
  type Storage,
  type StorageChanges,
} from '@pillowfund/core';
import Dexie from 'dexie';

/**
 * `Storage` on IndexedDB, through Dexie. One table per collection, keyed by `id` and nothing
 * else: from build step 8 records are encrypted, and IndexedDB can't index what it can't read,
 * so filtering happens in memory above this layer.
 *
 * IndexedDB copies records on the way in and out (structured clone), which is what the storage
 * contract asks for.
 */
export class DexieStorage implements Storage {
  readonly #db: Dexie;

  constructor(name = 'pillowfund') {
    this.#db = new Dexie(name);
    // A schema change means a new version here, with an upgrade function if data must move.
    this.#db.version(1).stores(Object.fromEntries(collectionNames.map((table) => [table, 'id'])));
  }

  collection<K extends CollectionName>(name: K): Collection<Entities[K]> {
    const table = this.#db.table<Entities[K], string>(name);
    return {
      get: (id) => table.get(id),
      getAll: () => table.toArray(),
      put: async (record) => {
        await table.put(record);
      },
      // In one transaction, so a failure part-way stores none of them.
      putMany: async (records) => {
        await this.#db.transaction('rw', table, () => table.bulkPut([...records]));
      },
      delete: (id) => table.delete(id),
      deleteMany: async (ids) => {
        await this.#db.transaction('rw', table, () => table.bulkDelete([...ids]));
      },
    };
  }

  /** One IndexedDB transaction across every table involved: a failure rolls all of it back. */
  async write(changes: StorageChanges): Promise<void> {
    const saves = Object.entries(changes.save ?? {});
    const removes = Object.entries(changes.remove ?? {});
    const names = new Set([...saves, ...removes].map(([name]) => name));
    if (names.size === 0) return;
    const tables = [...names].map((name) => this.#db.table(name));
    await this.#db.transaction('rw', tables, async () => {
      for (const [name, records] of saves) await this.#db.table(name).bulkPut([...records]);
      for (const [name, ids] of removes) await this.#db.table(name).bulkDelete([...ids]);
    });
  }

  async clear(): Promise<void> {
    const tables = this.#db.tables;
    await this.#db.transaction('rw', tables, () =>
      Promise.all(tables.map((table) => table.clear())),
    );
  }

  /** Closes the connection (tests open many databases). */
  close(): void {
    this.#db.close();
  }
}
