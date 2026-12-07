import {
  changedCollections,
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
    // Version 1 also had `payeeRules`; version 2 drops it (names come from history now).
    const tables = Object.fromEntries(collectionNames.map((table) => [table, 'id']));
    this.#db.version(1).stores({ ...tables, payeeRules: 'id' });
    this.#db.version(2).stores({ ...tables, payeeRules: null });
  }

  collection<K extends CollectionName>(name: K): Collection<Entities[K]> {
    const table = this.#db.table<Entities[K], string>(name);
    return {
      get: (id) => table.get(id),
      getAll: () => table.toArray(),
    };
  }

  /** One IndexedDB transaction across every table involved: a failure rolls all of it back. */
  async write(changes: StorageChanges): Promise<void> {
    const tables = changedCollections(changes).map((name) => this.#db.table(name));
    if (tables.length === 0) return;
    await this.#db.transaction('rw', tables, async () => {
      for (const [name, records] of Object.entries(changes.save ?? {})) {
        await this.#db.table(name).bulkPut([...records]);
      }
      for (const [name, ids] of Object.entries(changes.remove ?? {})) {
        await this.#db.table(name).bulkDelete([...ids]);
      }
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
