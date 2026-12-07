import { describe, expect, it } from 'vitest';
import type { Account, Category, Transaction } from '../model/types.ts';
import {
  groupTransactions,
  listItems,
  queryTransactions,
  totalsByCurrency,
  transfersGroup,
  uncategorized,
  type ListItem,
} from './list.ts';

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
  createdAt: '2026-01-01T00:00:00.000Z',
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
  it('lists the latest added first within a day', () => {
    const day = [
      tx({
        date: '2026-12-03',
        amount: -100,
        payee: 'First',
        createdAt: '2026-12-03T08:00:00.000Z',
      }),
      tx({
        date: '2026-12-03',
        amount: -200,
        payee: 'Third',
        createdAt: '2026-12-03T18:00:00.000Z',
      }),
      tx({
        date: '2026-12-03',
        amount: -300,
        payee: 'Second',
        createdAt: '2026-12-03T12:00:00.000Z',
      }),
    ];
    expect(
      queryTransactions(day, { month: '2026-12', monthStartDay: 1 }).map((t) => t.payee),
    ).toEqual(['Third', 'Second', 'First']);
  });

  it("returns the month's transactions, newest first", () => {
    expect(
      queryTransactions(all, { month: '2026-12', monthStartDay: 1 }).map((t) => t.date),
    ).toEqual(['2026-12-03', '2026-12-03', '2026-12-02', '2026-12-02', '2026-12-01']);
  });

  it('narrows down by account, category and uncategorized', () => {
    const payees = (query: Parameters<typeof queryTransactions>[1]) =>
      queryTransactions(all, query).map((t) => t.payee);
    expect(payees({ month: '2026-12', monthStartDay: 1, accountId: 'mono' })).toEqual(['Сільпо']);
    expect(payees({ month: '2026-12', monthStartDay: 1, categoryId: 'food' })).toEqual([
      'Сільпо',
      'Rimi',
    ]);
    expect(payees({ month: '2026-12', monthStartDay: 1, categoryId: uncategorized })).toEqual([
      'Salary',
    ]);
  });

  it('searches payee and note, ignoring case', () => {
    expect(
      queryTransactions(all, { month: '2026-12', monthStartDay: 1, search: ' RIMI ' }),
    ).toHaveLength(1);
    expect(
      queryTransactions(all, { month: '2026-12', monthStartDay: 1, search: 'ana' })[0]?.payee,
    ).toBe('Kofeinas');
    expect(
      queryTransactions(all, { month: '2026-12', monthStartDay: 1, search: 'сіль' }),
    ).toHaveLength(1);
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

/** Payees of plain rows, and "from→to" accounts of transfer rows. */
const describeItem = (item: ListItem) =>
  item.kind === 'transaction'
    ? item.transaction.payee
    : item.shown.map((side) => side.accountId).join('→');

describe('listItems', () => {
  const out = tx({
    date: '2026-12-05',
    amount: -5000,
    payee: '',
    transferId: 'tr',
    accountId: 'swed',
  });
  const into = tx({
    date: '2026-12-05',
    amount: 230000,
    payee: '',
    transferId: 'tr',
    accountId: 'mono',
  });
  const coffee = tx({ date: '2026-12-05', amount: -300, payee: 'Coffee' });

  it('shows both sides of a transfer as one item, where its first side was', () => {
    const items = listItems([into, coffee, out], [out, into, coffee]);
    expect(items.map(describeItem)).toEqual(['swed→mono', 'Coffee']);
    expect(items[0]).toMatchObject({ kind: 'transfer', from: out, to: into });
  });

  it('keeps a lone side, with the other side found among all transactions', () => {
    const [item] = listItems([into], [out, into]);
    expect(item).toEqual({ kind: 'transfer', key: into.id, shown: [into], from: out, to: into });
  });

  it("doesn't join sides on different dates, or when asked not to", () => {
    const later = { ...into, date: '2026-12-06' };
    expect(listItems([later, out], [out, later]).map(describeItem)).toEqual(['mono', 'swed']);
    expect(listItems([into, out], [out, into], false).map(describeItem)).toEqual(['mono', 'swed']);
  });
});

describe('groupTransactions', () => {
  const options = { accounts, categories, mainCurrency: 'EUR' as const, all: december };
  const sorted = queryTransactions(december, { month: '2026-12', monthStartDay: 1 });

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
    expect(groups.map((g) => g.key)).toEqual(['out', 'food', uncategorized, transfersGroup]);
    expect(groups[1]?.totals.map((t) => t.currency)).toEqual(['EUR', 'UAH']);
    expect(groups[3]?.totals).toEqual([]);
  });

  it('joins a transfer into one item by day and category, but not by account', () => {
    const out = tx({
      date: '2026-12-04',
      amount: -700,
      payee: '',
      transferId: 'p',
      accountId: 'swed',
    });
    const into = tx({
      date: '2026-12-04',
      amount: 700,
      payee: '',
      transferId: 'p',
      accountId: 'rev',
    });
    const both = [into, out];
    const all = { ...options, all: both };
    expect(groupTransactions(both, 'day', all)[0]?.items).toHaveLength(1);
    expect(groupTransactions(both, 'category', all)[0]?.items).toHaveLength(1);
    expect(groupTransactions(both, 'account', all).map((g) => g.items.length)).toEqual([1, 1]);
  });
});

describe('queryTransactions with a month start day', () => {
  it('shows the budget month from its start day to the day before the next', () => {
    const dates = ['2026-12-24', '2026-12-25', '2027-01-24', '2027-01-25'];
    const all = dates.map((date) => tx({ date, amount: -100 }));
    expect(
      queryTransactions(all, { month: '2027-01', monthStartDay: 25 }).map((t) => t.date),
    ).toEqual(['2027-01-24', '2026-12-25']);
  });
});
