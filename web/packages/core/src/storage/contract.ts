import { beforeEach, describe, expect, it } from 'vitest';
import type { Account, ImportPreset, Transaction } from '../model/types.ts';
import type { Storage } from './storage.ts';

/**
 * The behavior every `Storage` implementation must have. Run it against each one:
 *
 *   describeStorageContract('DexieStorage', () => new DexieStorage(freshDbName()));
 *
 * `create` must return an empty storage each time.
 */
export function describeStorageContract(name: string, create: () => Storage | Promise<Storage>) {
  describe(`${name} (storage contract)`, () => {
    let storage: Storage;

    beforeEach(async () => {
      storage = await create();
    });

    const account: Account = {
      id: 'acc-1',
      name: 'Swedbank card',
      type: 'checking',
      currency: 'EUR',
      openingBalance: 120_000,
      openingDate: '2026-12-01',
      archived: false,
    };

    const transaction = (id: string, amount: number): Transaction => ({
      id,
      accountId: 'acc-1',
      date: '2026-12-03',
      amount,
      payee: 'Rimi',
      categoryId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    it('returns undefined for a missing record', async () => {
      expect(await storage.collection('accounts').get('nope')).toBeUndefined();
    });

    it('stores and reads back a record', async () => {
      await storage.write({ save: { accounts: [account] } });
      expect(await storage.collection('accounts').get('acc-1')).toEqual(account);
    });

    it('replaces a record with the same id', async () => {
      await storage.write({ save: { accounts: [account] } });
      await storage.write({ save: { accounts: [{ ...account, name: 'Swedbank' }] } });
      expect(await storage.collection('accounts').getAll()).toEqual([
        { ...account, name: 'Swedbank' },
      ]);
    });

    it('deletes records, ignoring missing ones', async () => {
      const three = [transaction('t1', -320), transaction('t2', -2480), transaction('t3', -150)];
      await storage.write({ save: { transactions: three } });
      await storage.write({ remove: { transactions: ['t1', 't3', 'never-existed'] } });
      expect((await storage.collection('transactions').getAll()).map((t) => t.id)).toEqual(['t2']);
    });

    it('writes saves and deletes across collections together', async () => {
      await storage.write({ save: { transactions: [transaction('t1', -320)] } });
      await storage.write({
        save: { accounts: [account], transactions: [transaction('t2', -2480)] },
        remove: { transactions: ['t1'] },
      });
      expect(await storage.collection('accounts').getAll()).toEqual([account]);
      expect((await storage.collection('transactions').getAll()).map((t) => t.id)).toEqual(['t2']);
    });

    it('changes nothing when part of a write fails', async () => {
      await storage.write({ save: { transactions: [transaction('t1', -320)] } });
      const broken = { ...transaction('t3', -150), id: undefined } as unknown as Transaction;
      await expect(
        storage.write({
          save: { accounts: [account], transactions: [transaction('t2', -2480), broken] },
          remove: { transactions: ['t1'] },
        }),
      ).rejects.toThrow();
      expect(await storage.collection('accounts').getAll()).toEqual([]);
      expect((await storage.collection('transactions').getAll()).map((t) => t.id)).toEqual(['t1']);
    });

    it('keeps collections apart', async () => {
      await storage.write({ save: { accounts: [account] } });
      expect(await storage.collection('transactions').getAll()).toEqual([]);
    });

    it('clears everything', async () => {
      await storage.write({
        save: { accounts: [account], transactions: [transaction('t1', -320)] },
      });
      await storage.clear();
      expect(await storage.collection('accounts').getAll()).toEqual([]);
      expect(await storage.collection('transactions').getAll()).toEqual([]);
    });

    it('keeps nested fields, and leaves absent optional fields absent', async () => {
      const preset: ImportPreset = {
        id: 'p1',
        name: 'Swedbank CSV',
        header: ['Data', 'Gavėjas', 'Suma'],
        columns: { date: 0, amount: 3, payee: 1 },
        dateFormat: 'DD.MM.YYYY',
        decimalSeparator: ',',
      };
      await storage.write({ save: { importPresets: [preset] } });
      const stored = await storage.collection('importPresets').get('p1');
      expect(stored).toEqual(preset);
      expect(stored && 'note' in stored.columns).toBe(false);
    });

    it('keeps its own copy, so changing the original after a write changes nothing', async () => {
      const original = { ...account };
      await storage.write({ save: { accounts: [original] } });
      original.name = 'Changed';
      expect((await storage.collection('accounts').get('acc-1'))?.name).toBe('Swedbank card');
    });

    it('hands out copies, so changing a result changes nothing stored', async () => {
      const presets = storage.collection('importPresets');
      const preset: ImportPreset = {
        id: 'p1',
        name: 'Swedbank CSV',
        header: ['Data', 'Gavėjas', 'Suma'],
        columns: { date: 0, amount: 3, payee: 1 },
        dateFormat: 'DD.MM.YYYY',
        decimalSeparator: ',',
      };
      await storage.write({ save: { importPresets: [preset] } });
      const first = await presets.get('p1');
      if (first) first.columns.amount = 99;
      expect((await presets.get('p1'))?.columns.amount).toBe(3);
    });
  });
}
