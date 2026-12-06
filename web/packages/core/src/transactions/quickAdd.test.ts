import { describe, expect, it } from 'vitest';
import { defaultCategories, defaultCategoryId } from '../model/defaults.ts';
import type { Account, Category, Transaction } from '../model/types.ts';
import {
  guessCategory,
  keywordCategory,
  parseQuickAdd,
  payeeKey,
  pickAccount,
  usableCategories,
} from './quickAdd.ts';

describe('parseQuickAdd', () => {
  it.each([
    ['12.50 coffee', -1250, 'Coffee'],
    ['coffee 12.50', -1250, 'Coffee'],
    ['12,50 coffee', -1250, 'Coffee'],
    ['  4   bus   ticket ', -400, 'Bus ticket'],
    ['€12 lunch', -1200, 'Lunch'],
    ['€ 12 lunch', -1200, 'Lunch'],
    ['250 грн таксі', -25000, 'Таксі'],
    ['кава 85 ₴', -8500, 'Кава'],
    ['85 uah кава', -8500, 'Кава'],
    ['1,240.50 rent', -124050, 'Rent'],
    ['+2400 salary', 240000, 'Salary'],
    ['salary +2400', 240000, 'Salary'],
    ['-3.20 bus', -320, 'Bus'],
    ['−3,20 bus', -320, 'Bus'],
    ['12 IKEA', -1200, 'IKEA'],
  ])('reads %j', (text, amount, payee) => {
    expect(parseQuickAdd(text)).toEqual({ amount, payee });
  });

  it('prefers an amount at the start, so numbers in the payee stay there', () => {
    expect(parseQuickAdd('5 7eleven')).toEqual({ amount: -500, payee: '7eleven' });
    expect(parseQuickAdd('2 coffees 6')).toEqual({ amount: -200, payee: 'Coffees 6' });
  });

  it('reports a missing amount or payee', () => {
    expect(parseQuickAdd('')).toEqual({ amount: null, payee: '' });
    expect(parseQuickAdd('coffee')).toEqual({ amount: null, payee: 'Coffee' });
    expect(parseQuickAdd('12.50')).toEqual({ amount: -1250, payee: '' });
    expect(parseQuickAdd('12.50 €')).toEqual({ amount: -1250, payee: '' });
  });

  it('ignores zero and amounts it cannot read', () => {
    expect(parseQuickAdd('0 coffee')).toEqual({ amount: null, payee: '0 coffee' });
    expect(parseQuickAdd('12.5.5 coffee')).toEqual({ amount: null, payee: '12.5.5 coffee' });
    expect(parseQuickAdd('coffee 1,2,3')).toEqual({ amount: null, payee: 'Coffee 1,2,3' });
  });
});

describe('guessCategory', () => {
  const categories = defaultCategories('en');
  const id = defaultCategoryId;

  const tx = (payee: string, categoryId: string | null, date = '2026-11-01'): Transaction => ({
    id: `${payee}-${date}`,
    accountId: 'a',
    date,
    amount: -100,
    payee,
    categoryId,
    createdAt: '2026-01-01T00:00:00.000Z',
  });

  const guess = (payee: string, amount = -100, transactions: Transaction[] = []) =>
    guessCategory({ payee, amount, categories, transactions });

  it('reuses the category of the latest transaction with that payee', () => {
    const history = [
      tx('Kofeinas', id('fun'), '2026-10-01'),
      tx('kofeinas ', id('eatingOut'), '2026-11-20'),
      tx('Kofeinas', null, '2026-11-25'),
      tx('Rimi', id('groceries'), '2026-12-01'),
    ];
    expect(guess('KOFEINAS', -100, history)).toBe(id('eatingOut'));
  });

  it('prefers history over keywords', () => {
    expect(guess('Coffee', -100, [tx('coffee', id('groceries'))])).toBe(id('groceries'));
  });

  it('finds a category named in the text, including your own', () => {
    const own: Category = {
      id: 'mine',
      name: 'Cat food',
      group: 'Home',
      kind: 'expense',
      archived: false,
    };
    expect(guess('Groceries')).toBe(id('groceries'));
    expect(guess('Weekly eating out')).toBe(id('eatingOut'));
    expect(
      guessCategory({
        payee: 'Cat food',
        amount: -100,
        categories: [...categories, own],
        transactions: [],
      }),
    ).toBe('mine');
  });

  it.each([
    ['Coffee', 'eatingOut'],
    ['Lunch with Ana', 'eatingOut'],
    ['Таксі додому', 'transport'],
    ['Піцу', 'eatingOut'],
    ['Pharmacy', 'health'],
    ['Аптека', 'health'],
    ['Birthday gift', 'gifts'],
  ] as const)('guesses %j from everyday words', (payee, key) => {
    expect(guess(payee)).toBe(id(key));
  });

  it('looks only among income categories for income', () => {
    expect(guess('Salary', 240000)).toBe(id('salary'));
    expect(guess('Refund', 1500)).toBe(id('otherIncome'));
    expect(guess('Coffee', 1500)).toBeNull();
  });

  it('skips archived categories and the ones history points to', () => {
    const archived = categories.map((category) =>
      category.id === id('eatingOut') ? { ...category, archived: true } : category,
    );
    const history = [tx('Coffee', id('eatingOut'))];
    expect(
      guessCategory({ payee: 'Coffee', amount: -100, categories: archived, transactions: history }),
    ).toBeNull();
  });

  it('guesses nothing for unknown text', () => {
    expect(guess('Kavun')).toBeNull();
    expect(guess('')).toBeNull();
  });
});

describe('pickAccount', () => {
  const account = (id: string, name: string, currency: 'EUR' | 'UAH' = 'EUR'): Account => ({
    id,
    name,
    type: 'checking',
    currency,
    openingBalance: 0,
    openingDate: '2026-01-01',
    archived: false,
  });
  // Listed in ID order, as IndexedDB returns them.
  const accounts = [
    account('a', 'Monobank', 'UAH'),
    account('b', 'Swedbank'),
    account('c', 'Revolut'),
  ];
  const spent = (accountId: string, date: string): Transaction => ({
    id: `${accountId}-${date}`,
    accountId,
    date,
    amount: -100,
    payee: 'Shop',
    categoryId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  const pick = (preferredId: string | null, transactions: Transaction[] = []) =>
    pickAccount({ accounts, transactions, mainCurrency: 'EUR', preferredId })?.id;

  it('uses the account quick add used last', () => {
    expect(pick('a', [spent('b', '2026-12-01')])).toBe('a');
  });

  it('falls back to the account of the most recent transaction', () => {
    expect(pick(null, [spent('c', '2026-11-01'), spent('b', '2026-12-01')])).toBe('b');
    expect(pick('gone', [spent('c', '2026-11-01'), spent('gone', '2026-12-02')])).toBe('c');
  });

  it('otherwise picks the first main-currency account by name, not storage order', () => {
    expect(pick(null)).toBe('c');
    expect(
      pickAccount({ accounts, transactions: [], mainCurrency: 'UAH', preferredId: null })?.id,
    ).toBe('a');
    expect(
      pickAccount({ accounts: [], transactions: [], mainCurrency: 'EUR', preferredId: null }),
    ).toBeUndefined();
  });
});

describe('category guessing helpers', () => {
  const categories = defaultCategories('en');

  it('keeps active categories of the kind the amount needs', () => {
    const archived = categories.map((category) =>
      category.id === defaultCategoryId('groceries') ? { ...category, archived: true } : category,
    );
    const spending = usableCategories(archived, -500);
    expect(spending.has(defaultCategoryId('eatingOut'))).toBe(true);
    expect(spending.has(defaultCategoryId('groceries'))).toBe(false);
    expect(spending.has(defaultCategoryId('salary'))).toBe(false);
    expect([...usableCategories(categories, 500).values()].every((c) => c.kind === 'income')).toBe(
      true,
    );
  });

  it('compares payees by trimmed, lowercased, single-spaced text', () => {
    expect(payeeKey('  Corner   COFFEE ')).toBe('corner coffee');
  });

  it('finds a default category from everyday words', () => {
    expect(keywordCategory('corner coffee', usableCategories(categories, -500))).toBe(
      defaultCategoryId('eatingOut'),
    );
    expect(keywordCategory('corner coffee', usableCategories(categories, 500))).toBeNull();
  });
});
