import { describe, expect, it } from 'vitest';
import type { Transaction } from '../model/types.ts';
import {
  accountBalance,
  accountChoices,
  accountsByName,
  accountDeletion,
  accountProblems,
  editAccount,
  newAccount,
  type AccountInput,
} from './accounts.ts';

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
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  it('adds transactions after the opening date, for this account only', () => {
    const transactions = [
      tx('acc', '2026-11-30', -9_999), // before opening: already in the opening balance
      tx('acc', '2026-12-01', -2_480), // on the opening date: already in it too
      tx('acc', '2026-12-02', -1_500),
      tx('acc', '2026-12-03', 240_000),
      tx('other', '2026-12-03', -320),
    ];
    expect(accountBalance(account, transactions)).toBe(120_000 - 1_500 + 240_000);
  });

  it("matches the bank after adding an account and importing today's rows", () => {
    // The bank shows €100 at 18:00, after a €3.20 coffee that morning.
    const card = newAccount({ ...input, openingBalance: 10_000, openingDate: '2026-12-06' });
    const imported = [tx(card.id, '2026-12-05', -4_000), tx(card.id, '2026-12-06', -320)];
    expect(accountBalance(card, imported)).toBe(10_000);
  });

  it('is the opening balance with no transactions', () => {
    expect(accountBalance(account, [])).toBe(120_000);
  });
});

describe('editAccount', () => {
  it('changes the fields and keeps the ID and archived flag', () => {
    const account = { ...newAccount(input), archived: true };
    const edited = editAccount(account, { ...input, name: ' Card ', openingBalance: 500 });
    expect(edited).toEqual({ ...account, name: 'Card', openingBalance: 500 });
  });

  it('refuses invalid input', () => {
    expect(() => editAccount(newAccount(input), { ...input, name: '' })).toThrow();
  });
});

describe('accountDeletion', () => {
  const account = { ...newAccount(input), id: 'card' };
  const tx = (id: string, accountId: string, changes: Partial<Transaction> = {}): Transaction => ({
    id,
    accountId,
    date: '2026-12-02',
    amount: -500,
    payee: 'Shop',
    categoryId: 'default:groceries',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...changes,
  });
  const transactions = [
    tx('coffee', 'card'),
    tx('out', 'card', { payee: '', categoryId: null, transferId: 't1' }),
    tx('in', 'savings', {
      amount: 500,
      payee: '',
      categoryId: null,
      transferId: 't1',
      note: 'Kept',
    }),
    tx('other-transfer', 'savings', { payee: '', categoryId: null, transferId: 't2' }),
    tx('lunch', 'savings'),
  ];

  it("removes the account's transactions and turns the other sides of its transfers plain", () => {
    const deletion = accountDeletion(account, transactions);
    expect(deletion.remove).toEqual(['coffee', 'out']);
    expect(deletion.save).toEqual([
      {
        id: 'in',
        createdAt: '2026-01-01T00:00:00.000Z',
        accountId: 'savings',
        date: '2026-12-02',
        amount: 500,
        payee: 'Swedbank card',
        categoryId: null,
        note: 'Kept',
      },
    ]);
  });

  it('changes nothing for an account with no transactions', () => {
    expect(accountDeletion({ ...account, id: 'empty' }, transactions)).toEqual({
      remove: [],
      save: [],
    });
  });
});

describe('account choices', () => {
  const account = (name: string, archived = false) => ({
    ...newAccount({ ...input, name }),
    archived,
  });
  const revolut = account('Revolut');
  const cash = account('cash');
  const monobank = account('Monobank', true);
  const old = account('Old card', true);
  const all = [revolut, monobank, cash, old];

  it('sorts accounts by name, ignoring case', () => {
    expect(accountsByName(all).map((a) => a.name)).toEqual([
      'cash',
      'Monobank',
      'Old card',
      'Revolut',
    ]);
  });

  it('offers the active accounts by name', () => {
    expect(accountChoices(all)).toEqual([cash, revolut]);
  });

  it('keeps the archived accounts a record already uses, in name order', () => {
    expect(accountChoices(all, [monobank.id, revolut.id])).toEqual([cash, monobank, revolut]);
  });
});
