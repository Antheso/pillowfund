import { describe, expect, it } from 'vitest';
import { newTransaction, transactionProblems, type TransactionInput } from './transactions.ts';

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
  it('builds a record with a new ID and a trimmed payee', () => {
    const transaction = newTransaction(valid);
    expect(transaction).toEqual({
      id: expect.any(String),
      accountId: 'account-1',
      date: '2026-12-03',
      amount: -1250,
      payee: 'Coffee',
      categoryId: 'default:eatingOut',
    });
    expect(newTransaction(valid).id).not.toBe(transaction.id);
  });

  it('refuses invalid input', () => {
    expect(() => newTransaction({ ...valid, amount: 0 })).toThrow(/Invalid transaction/);
  });
});
