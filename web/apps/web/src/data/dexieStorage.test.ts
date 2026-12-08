import 'fake-indexeddb/auto';
import { describeStorageContract } from '@pillowfund/core/testing';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { DexieStorage } from './dexieStorage';

// fake-indexeddb gives Node a real IndexedDB implementation; each test gets its own database.
let count = 0;
describeStorageContract('DexieStorage', () => new DexieStorage(`test-${++count}`));

describe('opening an older database', () => {
  it('keeps the records and drops the payee rules version 1 had', async () => {
    const name = `old-${++count}`;
    const old = new Dexie(name);
    old.version(1).stores({ transactions: 'id', settings: 'id', payeeRules: 'id' });
    await old.table('transactions').put({ id: 't1', payee: 'Rimi' });
    await old.table('payeeRules').put({ id: 'payee:1', match: 'rimi', payee: 'Rimi' });
    old.close();

    const storage = new DexieStorage(name);
    expect(await storage.collection('transactions').getAll()).toEqual([
      { id: 't1', payee: 'Rimi' },
    ]);
    storage.close();

    const reopened = await new Dexie(name).open();
    expect(reopened.tables.map((table) => table.name)).not.toContain('payeeRules');
    reopened.close();
  });
});
