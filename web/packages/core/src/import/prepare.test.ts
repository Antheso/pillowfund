import { describe, expect, it } from 'vitest';
import { defaultCategories } from '../model/defaults.ts';
import type { Account, Transaction } from '../model/types.ts';
import { importHash } from './hash.ts';
import { prepareImport } from './prepare.ts';
import type { ImportRow } from './types.ts';

const account = (id: string): Account => ({
  id,
  name: id,
  type: 'checking',
  currency: 'EUR',
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});

const row = (text: string, amount: number, key: string): ImportRow => ({
  date: '2026-11-02',
  amount,
  currency: 'EUR',
  text,
  key,
});

describe('prepareImport', () => {
  it('drafts the rows, names their payees and matches transfers, in one call', async () => {
    const imported: Transaction = {
      id: 'old',
      accountId: 'card',
      date: '2026-11-01',
      amount: -100,
      payee: 'Bakery',
      categoryId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      importHash: await importHash('revolut', 'k1', 0),
    };
    const savingsSide: Transaction = {
      id: 'in',
      accountId: 'savings',
      date: '2026-11-02',
      amount: 5000,
      payee: 'From card',
      categoryId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const history = [imported, savingsSide];

    const drafts = await prepareImport(
      {
        formatId: 'revolut',
        rows: [
          row('Bakery', -100, 'k1'),
          row('RIMI HYPER 01234 VILNIUS', -2480, 'k2'),
          row('To savings', -5000, 'k3'),
        ],
        accountCurrency: 'EUR',
        existing: [imported],
      },
      { rules: [], categories: defaultCategories('en'), history },
      { accountId: 'card', accounts: [account('card'), account('savings')] },
    );

    expect(drafts.map((draft) => draft.include)).toEqual([false, true, true]);
    expect(drafts[1]?.payee).toBe('Rimi');
    expect(drafts[2]?.transfer).toMatchObject({ transactionId: 'in', accountId: 'savings' });
  });
});
