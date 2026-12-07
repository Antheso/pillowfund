import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../model/types.ts';
import {
  editedRecords,
  editorChanges,
  editorStart,
  type EditorContext,
  type NewTransactionDefaults,
} from './editing.ts';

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
  createdAt: '2026-01-01T00:00:00.000Z',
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

const context: EditorContext = { transactions, accounts };
const defaults: NewTransactionDefaults = { accountId: () => 'cur', date: '2026-12-06' };

describe('editedRecords', () => {
  it('is both sides of a transfer, the transaction itself, or nothing for a new one', () => {
    expect(editedRecords(into, transactions)).toEqual([out, into]);
    expect(editedRecords(coffee, transactions)).toEqual([coffee]);
    expect(editedRecords(null, transactions)).toEqual([]);
  });
});

describe('editorStart', () => {
  it('starts a new transaction as money out, in the default account, on the default date', () => {
    expect(editorStart(null, context, defaults)).toEqual({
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
    expect(editorStart(coffee, context, defaults)).toEqual({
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
    expect(editorStart(refund, context, defaults)).toMatchObject({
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
    expect(editorStart(out, context, defaults)).toMatchObject({ ...expected, date: '2026-11-30' });
    expect(editorStart(into, context, defaults)).toMatchObject({ ...expected, date: '2026-12-01' });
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
    const changes = editorChanges(null, context, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: expect.any(String) }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('edits a transaction in place', () => {
    const changes = editorChanges(coffee, context, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: 'coffee' }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('turns a transaction into a transfer, keeping it as the side its sign matches', () => {
    const changes = editorChanges(coffee, context, {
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
    const changes = editorChanges(out, context, {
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
    const changes = editorChanges(into, context, {
      kind: 'transaction',
      input: { ...plain, accountId: 'cur', amount: 5000, payee: 'Gift' },
    });
    expect(changes.save?.transactions).toMatchObject([
      { id: 'in', accountId: 'cur', amount: 5000 },
    ]);
    expect(changes.save?.transactions?.[0]).not.toHaveProperty('transferId');
    expect(changes.remove?.transactions).toEqual(['out']);
  });

  it('turns money in into a transfer from the account in To, moving it there', () => {
    const changes = editorChanges(refund, context, {
      kind: 'transfer',
      input: {
        fromAccountId: 'sav',
        toAccountId: 'cur',
        amount: 2000,
        received: null,
        date: '2026-12-03',
      },
    });
    const [from, to] = changes.save?.transactions ?? [];
    expect(from).toMatchObject({ accountId: 'sav', amount: -2000 });
    expect(from).not.toHaveProperty('importHash');
    expect(to).toMatchObject({ id: 'refund', accountId: 'cur', amount: 2000, importHash: 'h-r' });
  });

  it('turns a transfer back into a plain transaction from the sending side too', () => {
    const changes = editorChanges(out, context, { kind: 'transaction', input: plain });
    expect(changes.save?.transactions).toMatchObject([{ id: 'out', accountId: 'cur' }]);
    expect(changes.remove?.transactions).toEqual(['in']);
  });

  it('removes the other side of a hand-made transfer when it becomes a plain transaction', () => {
    const sent = record({ id: 'sent', amount: -1000, payee: '', transferId: 'y' });
    const got = record({ id: 'got', accountId: 'sav', amount: 1000, payee: '', transferId: 'y' });
    const changes = editorChanges(
      sent,
      { transactions: [sent, got], accounts },
      { kind: 'transaction', input: plain },
    );
    expect(changes.remove?.transactions).toEqual(['got']);
  });

  it("gives both sides of a transfer the form's note", () => {
    const noted = [
      { ...out, note: 'to savings' },
      { ...into, note: 'from current' },
    ];
    const [sending] = noted;
    if (!sending) throw new Error('no side');
    const changes = editorChanges(
      sending,
      { transactions: noted, accounts },
      {
        kind: 'transfer',
        input: {
          fromAccountId: 'cur',
          toAccountId: 'sav',
          amount: 5000,
          received: null,
          date: '2026-11-30',
          note: 'to savings',
        },
      },
    );
    expect(changes.save?.transactions?.map((side) => side.note)).toEqual([
      'to savings',
      'to savings',
    ]);
  });
});
