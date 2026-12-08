import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  editTransaction,
  newTransaction,
  transactionProblems,
  type TransactionInput,
} from './transactions.ts';

const valid: TransactionInput = {
  accountId: 'account-1',
  date: '2026-12-03',
  amount: -1250,
  payee: '  Coffee ',
  categoryId: 'default:eatingOut',
};

describe('transactionProblems', () => {
  it('accepts valid input, uncategorized included', () => {
    expect(transactionProblems(valid)).toEqual({});
    expect(transactionProblems({ ...valid, categoryId: null })).toEqual({});
  });

  it('reports each problem by field', () => {
    expect(
      transactionProblems({
        accountId: '',
        date: '2026-02-30',
        amount: 0,
        payee: '  ',
        categoryId: '',
      }),
    ).toEqual({
      accountId: 'required',
      date: 'invalid',
      amount: 'required',
      payee: 'required',
      categoryId: 'invalid',
    });
    expect(transactionProblems({ ...valid, amount: 12.5 }).amount).toBe('invalid');
    expect(transactionProblems({ ...valid, payee: 'x'.repeat(101) }).payee).toBe('invalid');
  });
});

describe('newTransaction', () => {
  afterEach(() => vi.useRealTimers());

  it('is stamped with when it was added', () => {
    vi.useFakeTimers({ now: new Date('2026-12-06T09:14:03.120Z') });
    expect(newTransaction(valid).createdAt).toBe('2026-12-06T09:14:03.120Z');
  });

  it('builds a record with a new ID and a trimmed payee', () => {
    const transaction = newTransaction(valid);
    expect(transaction).toEqual({
      id: expect.any(String),
      createdAt: expect.any(String),
      accountId: 'account-1',
      date: '2026-12-03',
      amount: -1250,
      payee: 'Coffee',
      categoryId: 'default:eatingOut',
    });
    expect(transaction).not.toHaveProperty('bankText');
    expect(newTransaction(valid).id).not.toBe(transaction.id);
  });

  it('refuses invalid input', () => {
    expect(() => newTransaction({ ...valid, amount: 0 })).toThrow(/Invalid transaction/);
  });
});

describe('notes', () => {
  it('stores a trimmed note and leaves out an empty one', () => {
    expect(newTransaction({ ...valid, note: '  with Ana ' }).note).toBe('with Ana');
    expect(newTransaction({ ...valid, note: '   ' })).not.toHaveProperty('note');
    expect(transactionProblems({ ...valid, note: 'x'.repeat(501) }).note).toBe('invalid');
  });
});

describe('editTransaction', () => {
  it('keeps when it was added', () => {
    const original = { ...newTransaction(valid), createdAt: '2026-11-01T10:00:00.000Z' };
    expect(editTransaction(original, { ...valid, payee: 'Tea' }).createdAt).toBe(
      '2026-11-01T10:00:00.000Z',
    );
  });

  it('applies the edits, keeping the ID, import hash, import and transfer link', () => {
    const original = {
      ...newTransaction({ ...valid, note: 'old' }),
      importHash: 'h1',
      importId: 'i1',
      transferId: 'x1',
    };
    const edited = editTransaction(original, {
      ...valid,
      amount: 300,
      payee: 'Refund',
      categoryId: null,
    });
    expect(edited).toEqual({
      id: original.id,
      createdAt: original.createdAt,
      accountId: 'account-1',
      date: '2026-12-03',
      amount: 300,
      payee: 'Refund',
      categoryId: null,
      importHash: 'h1',
      importId: 'i1',
      transferId: 'x1',
    });
  });

  it('refuses invalid input', () => {
    expect(() => editTransaction(newTransaction(valid), { ...valid, payee: '' })).toThrow();
  });
});
