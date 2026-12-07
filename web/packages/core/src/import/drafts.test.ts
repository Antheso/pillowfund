import { describe, expect, it } from 'vitest';
import type { Transaction } from '../model/types.ts';
import { draftImport } from './drafts.ts';
import { importHash } from './hash.ts';
import type { ImportRow } from './types.ts';

const row = (fields: Partial<ImportRow> = {}): ImportRow => ({
  date: '2026-11-02',
  amount: -320,
  currency: 'EUR',
  text: 'Coffee Corner',
  key: 'k1',
  ...fields,
});

const existing = (fields: Partial<Transaction>): Transaction => ({
  id: 't1',
  accountId: 'a1',
  date: '2026-11-02',
  amount: -320,
  payee: 'Coffee Corner',
  categoryId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...fields,
});

const draft = (rows: ImportRow[], transactions: Transaction[] = []) =>
  draftImport({ formatId: 'revolut', rows, accountCurrency: 'EUR', existing: transactions });

describe('draftImport', () => {
  it('ticks new rows and gives each an import hash', async () => {
    const [first] = await draft([row()]);
    expect(first).toEqual({
      row: row(),
      importHash: await importHash('revolut', 'k1', 0),
      include: true,
    });
  });

  it('keeps identical rows apart by occurrence, the same way on every import', async () => {
    const drafts = await draft([row(), row()]);
    expect(drafts.map((d) => d.importHash)).toEqual([
      await importHash('revolut', 'k1', 0),
      await importHash('revolut', 'k1', 1),
    ]);
  });

  it('skips rows already imported', async () => {
    const hash = await importHash('revolut', 'k1', 0);
    const [first, second] = await draft(
      [row(), row()],
      [existing({ id: 'old', importHash: hash })],
    );
    expect(first).toMatchObject({ include: false, reason: 'duplicate', matchId: 'old' });
    expect(second).toMatchObject({ include: true });
  });

  it('skips rows that look like one added by hand, within a day, each match once', async () => {
    const drafts = await draft(
      [row({ key: 'a' }), row({ key: 'b' }), row({ key: 'c', date: '2026-11-05' })],
      [existing({ id: 'hand', date: '2026-11-01' })],
    );
    expect(drafts.map((d) => [d.include, d.reason, d.matchId])).toEqual([
      [false, 'addedByHand', 'hand'],
      [true, undefined, undefined],
      [true, undefined, undefined],
    ]);
  });

  it('does not treat an imported transaction as one added by hand', async () => {
    const [first] = await draft([row()], [existing({ importHash: 'other' })]);
    expect(first?.include).toBe(true);
  });

  it('unticks rows in another currency, and the account decides when a row does not say', async () => {
    const drafts = await draft([
      row({ key: 'a', currency: 'UAH' }),
      row({ key: 'b', currency: 'PLN' }),
      row({ key: 'c', currency: '' }),
    ]);
    expect(drafts.map((d) => [d.include, d.reason])).toEqual([
      [false, 'otherCurrency'],
      [false, 'unsupportedCurrency'],
      [true, undefined],
    ]);
  });
});
