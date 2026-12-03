import { describe, expect, it } from 'vitest';
import type { Transaction } from '../model/types.ts';
import { accountBalance, accountProblems, newAccount, type AccountInput } from './accounts.ts';

const input: AccountInput = {
  name: '  Swedbank card ',
  type: 'checking',
  currency: 'EUR',
  openingBalance: 120_000,
  openingDate: '2026-12-01',
};

describe('accountProblems', () => {
  it('accepts valid input', () => {
    expect(accountProblems(input)).toEqual({});
  });

  it('requires a name', () => {
    expect(accountProblems({ ...input, name: '   ' })).toEqual({ name: 'required' });
  });

  it('rejects very long names, fractional cents and bad dates', () => {
    expect(
      accountProblems({
        ...input,
        name: 'x'.repeat(61),
        openingBalance: 12.5,
        openingDate: '1.12.2026',
      }),
    ).toEqual({ name: 'invalid', openingBalance: 'invalid', openingDate: 'invalid' });
  });
});

describe('newAccount', () => {
  it('trims the name and gives a random ID', () => {
    const first = newAccount(input);
    expect(first).toMatchObject({ name: 'Swedbank card', archived: false, currency: 'EUR' });
    expect(first.id).not.toBe(newAccount(input).id);
  });

  it('refuses invalid input', () => {
    expect(() => newAccount({ ...input, name: '' })).toThrow(/Invalid account/);
  });
});

describe('accountBalance', () => {
  const account = { ...newAccount(input), id: 'acc' };
  const tx = (accountId: string, date: string, amount: number): Transaction => ({
    id: `${accountId}-${date}-${amount}`,
    accountId,
    date,
    amount,
    payee: 'Rimi',
    categoryId: null,
  });

  it('adds transactions from the opening date on, for this account only', () => {
    const transactions = [
      tx('acc', '2026-11-30', -9_999), // before opening: already in the opening balance
      tx('acc', '2026-12-01', -2_480),
      tx('acc', '2026-12-03', 240_000),
      tx('other', '2026-12-03', -320),
    ];
    expect(accountBalance(account, transactions)).toBe(120_000 - 2_480 + 240_000);
  });

  it('is the opening balance with no transactions', () => {
    expect(accountBalance(account, [])).toBe(120_000);
  });
});
