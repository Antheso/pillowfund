import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../model/types.ts';
import { editedRecords, editorChanges, editorStart, type EditorContext } from './editing.ts';

const account = (id: string, name: string, currency: 'EUR' | 'UAH' = 'EUR'): Account => ({
  id,
  name,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});
const accounts = [
  account('cur', 'Current'),
  account('sav', 'Savings'),
  account('mono', 'Mono', 'UAH'),
];

const record = (
  fields: Partial<Transaction> & Pick<Transaction, 'id' | 'amount'>,
): Transaction => ({
  accountId: 'cur',
  date: '2026-12-03',
  payee: 'Shop',
  categoryId: null,
  ...fields,
});

// Current −€50 on Nov 30 and Savings +€50 on Dec 1, linked on import.
const out = record({
  id: 'out',
  amount: -5000,
  date: '2026-11-30',
  payee: '',
  transferId: 'x',
  importHash: 'h-out',
});
const into = record({
  id: 'in',
  accountId: 'sav',
  amount: 5000,
  date: '2026-12-01',
  payee: '',
  transferId: 'x',
  importHash: 'h-in',
});
const coffee = record({
  id: 'coffee',
  amount: -320,
  payee: 'Coffee',
  categoryId: 'eat',
  note: 'oat',
});
const refund = record({
  id: 'refund',
  accountId: 'sav',
  amount: 2000,
  payee: 'Shop',
  importHash: 'h-r',
});
const transactions = [out, into, coffee, refund];

const context = (fields: Partial<EditorContext> = {}): EditorContext => ({
  transactions,
  accounts,
  defaultAccountId: 'cur',
  defaultDate: '2026-12-06',
  ...fields,
});

describe('editedRecords', () => {
  it('is both sides of a transfer, the transaction itself, or nothing for a new one', () => {
    expect(editedRecords(into, transactions)).toEqual([out, into]);
    expect(editedRecords(coffee, transactions)).toEqual([coffee]);
    expect(editedRecords(null, transactions)).toEqual([]);
  });
});

describe('editorStart', () => {
  it('starts a new transaction as money out, in the default account, on the default date', () => {
    expect(editorStart(null, context())).toEqual({
      direction: 'out',
      amount: null,
      payee: '',
      categoryId: undefined,
      accountId: 'cur',
      toAccountId: 'sav',
      received: null,
      date: '2026-12-06',
      note: '',
    });
  });

  it('opens a transaction with its own fields', () => {
    expect(editorStart(coffee, context())).toEqual({
      direction: 'out',
      amount: 320,
      payee: 'Coffee',
      categoryId: 'eat',
      accountId: 'cur',
      toAccountId: 'sav',
      received: null,
      date: '2026-12-03',
      note: 'oat',
    });
    expect(editorStart(refund, context())).toMatchObject({
      direction: 'in',
      amount: 2000,
      accountId: 'sav',
      toAccountId: 'cur',
    });
  });

  it('opens either side of a transfer from the sending side', () => {
    const expected = {
      direction: 'transfer',
      amount: 5000,
      payee: '',
      accountId: 'cur',
      toAccountId: 'sav',
      received: 5000,
    };
    expect(editorStart(out, context())).toMatchObject({ ...expected, date: '2026-11-30' });
    expect(editorStart(into, context())).toMatchObject({ ...expected, date: '2026-12-01' });
  });
});

describe('editorChanges', () => {
  const plain = {
    accountId: 'cur',
    date: '2026-12-03',
    amount: -450,
    payee: 'Tea',
    categoryId: null,
  };

  it('adds a new transaction', () => {
    const changes = editorChanges(null, transactions, accounts, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: expect.any(String) }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('edits a transaction in place', () => {
    const changes = editorChanges(coffee, transactions, accounts, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: 'coffee' }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('turns a transaction into a transfer, keeping it as the side its sign matches', () => {
    const changes = editorChanges(coffee, transactions, accounts, {
      kind: 'transfer',
      input: {
        fromAccountId: 'cur',
        toAccountId: 'sav',
        amount: 320,
        received: null,
        date: '2026-12-03',
      },
    });
    const [from, to] = changes.save?.transactions ?? [];
    expect(from).toMatchObject({ id: 'coffee', accountId: 'cur', amount: -320 });
    expect(to).toMatchObject({ accountId: 'sav', amount: 320, transferId: from?.transferId });
  });

  it('moves both sides of an edited transfer to the date and note in the form', () => {
    const changes = editorChanges(out, transactions, accounts, {
      kind: 'transfer',
      input: {
        fromAccountId: 'cur',
        toAccountId: 'sav',
        amount: 5000,
        received: null,
        date: '2026-11-30',
        note: 'rent',
      },
    });
    expect(changes.save?.transactions).toMatchObject([
      { id: 'out', date: '2026-11-30', note: 'rent', importHash: 'h-out' },
      { id: 'in', date: '2026-11-30', note: 'rent', importHash: 'h-in' },
    ]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('turns a transfer back into a plain transaction and removes the other side', () => {
    const changes = editorChanges(into, transactions, accounts, {
      kind: 'transaction',
      input: { ...plain, accountId: 'cur', amount: 5000, payee: 'Gift' },
    });
    expect(changes.save?.transactions).toMatchObject([
      { id: 'in', accountId: 'cur', amount: 5000 },
    ]);
    expect(changes.save?.transactions?.[0]).not.toHaveProperty('transferId');
    expect(changes.remove?.transactions).toEqual(['out']);
  });
});
