import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../model/types.ts';
import { groupTransactions, queryTransactions, totalsByCurrency, uncategorized } from './list.ts';

const account = (id: string, name: string, currency: 'EUR' | 'UAH'): Account => ({
  id,
  name,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});
const accounts = [
  account('swed', 'Swedbank', 'EUR'),
  account('mono', 'Monobank', 'UAH'),
  account('rev', 'Revolut', 'EUR'),
];
const category = (id: string, name: string): Category => ({
  id,
  name,
  group: 'Food',
  kind: 'expense',
  archived: false,
});
const categories = [category('food', 'Groceries'), category('out', 'Eating out')];

let next = 0;
const tx = (fields: Partial<Transaction> & Pick<Transaction, 'date' | 'amount'>): Transaction => ({
  id: `t${++next}`,
  accountId: 'swed',
  payee: 'Shop',
  categoryId: null,
  ...fields,
});

const december = [
  tx({ date: '2026-12-01', amount: -1000, payee: 'Rimi', categoryId: 'food' }),
  tx({ date: '2026-12-03', amount: -450, payee: 'Kofeinas', categoryId: 'out', note: 'with Ana' }),
  tx({ date: '2026-12-03', amount: 240000, payee: 'Salary', accountId: 'rev' }),
  tx({
    date: '2026-12-02',
    amount: -25000,
    payee: 'Сільпо',
    accountId: 'mono',
    categoryId: 'food',
  }),
  tx({ date: '2026-12-02', amount: -5000, payee: 'To savings', transferId: 'x' }),
];
const all = [tx({ date: '2026-11-30', amount: -100, payee: 'Rimi' }), ...december];

describe('queryTransactions', () => {
  it("returns the month's transactions, newest first", () => {
    expect(queryTransactions(all, { month: '2026-12' }).map((t) => t.date)).toEqual([
      '2026-12-03',
      '2026-12-03',
      '2026-12-02',
      '2026-12-02',
      '2026-12-01',
    ]);
  });

  it('narrows down by account, category and uncategorized', () => {
    const payees = (query: Parameters<typeof queryTransactions>[1]) =>
      queryTransactions(all, query).map((t) => t.payee);
    expect(payees({ month: '2026-12', accountId: 'mono' })).toEqual(['Сільпо']);
    expect(payees({ month: '2026-12', categoryId: 'food' })).toEqual(['Сільпо', 'Rimi']);
    expect(payees({ month: '2026-12', categoryId: uncategorized })).toEqual([
      'Salary',
      'To savings',
    ]);
  });

  it('searches payee and note, ignoring case', () => {
    expect(queryTransactions(all, { month: '2026-12', search: ' RIMI ' })).toHaveLength(1);
    expect(queryTransactions(all, { month: '2026-12', search: 'ana' })[0]?.payee).toBe('Kofeinas');
    expect(queryTransactions(all, { month: '2026-12', search: 'сіль' })).toHaveLength(1);
  });
});

describe('totalsByCurrency', () => {
  it('adds up in, out and net per currency, main currency first, without transfers', () => {
    expect(totalsByCurrency(december, accounts, 'UAH')).toEqual([
      { currency: 'UAH', in: 0, out: -25000, net: -25000 },
      { currency: 'EUR', in: 240000, out: -1450, net: 238550 },
    ]);
  });

  it('skips transactions whose account is gone', () => {
    expect(
      totalsByCurrency(
        [tx({ date: '2026-12-01', amount: -1, accountId: 'gone' })],
        accounts,
        'EUR',
      ),
    ).toEqual([]);
  });
});

describe('groupTransactions', () => {
  const options = { accounts, categories, mainCurrency: 'EUR' as const };
  const sorted = queryTransactions(december, { month: '2026-12' });

  it('groups by day, newest first, with per-currency subtotals', () => {
    const groups = groupTransactions(sorted, 'day', options);
    expect(groups.map((g) => g.key)).toEqual(['2026-12-03', '2026-12-02', '2026-12-01']);
    expect(groups[1]?.totals).toEqual([{ currency: 'UAH', in: 0, out: -25000, net: -25000 }]);
  });

  it('groups by account name', () => {
    expect(groupTransactions(sorted, 'account', options).map((g) => g.key)).toEqual([
      'mono',
      'rev',
      'swed',
    ]);
  });

  it('groups by category name, uncategorized last', () => {
    const groups = groupTransactions(sorted, 'category', options);
    expect(groups.map((g) => g.key)).toEqual(['out', 'food', uncategorized]);
    expect(groups[1]?.totals.map((t) => t.currency)).toEqual(['EUR', 'UAH']);
  });
});
