import { describe, expect, it } from 'vitest';
import type { Account, Budget, Category, Transaction } from '../model/types.ts';
import { summarizeMonth, type MonthSummaryInput } from './summary.ts';

const account = (id: string, currency: Account['currency'], archived = false): Account => ({
  id,
  name: id,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived,
});

const categories: Category[] = [
  { id: 'groceries', name: 'Groceries', group: 'Food', kind: 'expense', archived: false },
  { id: 'eating-out', name: 'Eating out', group: 'Food', kind: 'expense', archived: false },
  { id: 'salary', name: 'Salary', group: 'Income', kind: 'income', archived: false },
];

let nextId = 0;
const tx = (
  amount: number,
  categoryId: string | null,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id: `t${++nextId}`,
  accountId: 'swedbank',
  date: '2026-12-10',
  amount,
  payee: 'Someone',
  categoryId,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
});

const budget = (categoryId: string, amount: number, month = '2026-12'): Budget => ({
  id: `${month}:${categoryId}`,
  month,
  categoryId,
  amount,
});

function summarize(overrides: Partial<MonthSummaryInput>) {
  return summarizeMonth({
    month: '2026-12',
    monthStartDay: 1,
    mainCurrency: 'EUR',
    accounts: [account('swedbank', 'EUR')],
    categories,
    transactions: [],
    budgets: [],
    ...overrides,
  });
}

describe('summarizeMonth', () => {
  it('adds up income, spending and what is left (the Home mockup numbers)', () => {
    const summary = summarize({
      transactions: [tx(240000, 'salary'), tx(-21200, 'groceries'), tx(-64800, 'eating-out')],
      budgets: [budget('groceries', 40000), budget('eating-out', 170000)],
    });
    expect(summary).toMatchObject({
      income: 240000,
      spent: 86000,
      budgeted: 210000,
      leftToSpend: 124000,
    });
  });

  it('totals a budget month from payday to payday with a later start day', () => {
    const summary = summarize({
      month: '2027-01',
      monthStartDay: 25,
      transactions: [
        tx(-100, 'groceries', { date: '2026-12-24' }),
        tx(-200, 'groceries', { date: '2026-12-25' }),
        tx(-400, 'groceries', { date: '2027-01-24' }),
        tx(-800, 'groceries', { date: '2027-01-25' }),
      ],
      budgets: [budget('groceries', 1000, '2027-01')],
    });
    expect(summary.spent).toBe(600);
    expect(summary.budgets).toEqual([
      { categoryId: 'groceries', limit: 1000, spent: 600, left: 400 },
    ]);
  });

  it('reports each budget with what was spent and what is left, negative when over', () => {
    const summary = summarize({
      transactions: [tx(-21200, 'groceries'), tx(-14000, 'eating-out')],
      budgets: [budget('groceries', 40000), budget('eating-out', 12000)],
    });
    expect(summary.budgets).toEqual([
      { categoryId: 'groceries', limit: 40000, spent: 21200, left: 18800 },
      { categoryId: 'eating-out', limit: 12000, spent: 14000, left: -2000 },
    ]);
  });

  it('counts spending without a budget in the total, and budgets with no spending as zero', () => {
    const summary = summarize({
      transactions: [tx(-5000, null)],
      budgets: [budget('groceries', 40000)],
    });
    expect(summary.spent).toBe(5000);
    expect(summary.leftToSpend).toBe(35000);
    expect(summary.budgets[0]?.spent).toBe(0);
  });

  it('lets a refund lower spending instead of counting as income', () => {
    const summary = summarize({ transactions: [tx(-5000, 'groceries'), tx(1200, 'groceries')] });
    expect(summary).toMatchObject({ income: 0, spent: 3800 });
  });

  it('treats uncategorized money in as income', () => {
    expect(summarize({ transactions: [tx(3000, null)] }).income).toBe(3000);
  });

  it('ignores transfers', () => {
    const summary = summarize({
      transactions: [tx(-50000, null, { transferId: 'x' }), tx(50000, null, { transferId: 'x' })],
    });
    expect(summary).toMatchObject({ income: 0, spent: 0 });
  });

  it('ignores other months', () => {
    const summary = summarize({
      transactions: [tx(-5000, 'groceries', { date: '2026-11-30' })],
      budgets: [budget('groceries', 40000, '2026-11')],
    });
    expect(summary).toMatchObject({ spent: 0, budgeted: 0, budgets: [] });
  });

  it('leaves accounts in another currency out of every total, and lists them', () => {
    const monobank = account('monobank', 'UAH');
    const summary = summarize({
      accounts: [account('swedbank', 'EUR'), monobank, account('old-uah', 'UAH', true)],
      transactions: [tx(-12000, 'groceries', { accountId: 'monobank' }), tx(-500, 'groceries')],
      budgets: [budget('groceries', 40000)],
    });
    expect(summary.spent).toBe(500);
    expect(summary.budgets[0]?.spent).toBe(500);
    expect(summary.uncountedAccounts).toEqual([monobank]);
  });
});
