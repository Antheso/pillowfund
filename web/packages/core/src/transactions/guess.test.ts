import { describe, expect, it } from 'vitest';
import { defaultCategories, defaultCategoryId } from '../model/defaults.ts';
import type { Category, Transaction } from '../model/types.ts';
import { categoryGuesser, type GuessQuery } from './guess.ts';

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

const guess = (
  payee: string,
  query: Partial<GuessQuery> = {},
  history: readonly Transaction[] = [],
  known: readonly Category[] = categories,
) => categoryGuesser(history, known)({ payee, kind: 'expense', ...query });

describe('categoryGuesser', () => {
  describe('1. what you filed that payee under last time', () => {
    it('reuses the category of the latest transaction with that payee', () => {
      const history = [
        tx('Kofeinas', id('fun'), '2026-10-01'),
        tx('kofeinas ', id('eatingOut'), '2026-11-20'),
        tx('Kofeinas', null, '2026-11-25'),
        tx('Rimi', id('groceries'), '2026-12-01'),
      ];
      expect(guess('KOFEINAS', {}, history)).toBe(id('eatingOut'));
    });

    it('breaks a same-day tie by the one added later', () => {
      const history = [
        { ...tx('Kofeinas', id('fun')), createdAt: '2026-11-01T12:00:00.000Z' },
        { ...tx('Kofeinas', id('eatingOut')), createdAt: '2026-11-01T09:00:00.000Z' },
      ];
      expect(guess('Kofeinas', {}, history)).toBe(id('fun'));
    });

    it('comes before a chain, a merchant code, a named category and everyday words', () => {
      expect(guess('IKEA', { mcc: '5411' }, [tx('Ikea', id('homeAndBills'))])).toBe(
        id('homeAndBills'),
      );
      expect(guess('Coffee', {}, [tx('coffee', id('groceries'))])).toBe(id('groceries'));
    });

    it('never learns from transfer sides', () => {
      const side = { ...tx('Bolt', id('fun')), transferId: 't' };
      expect(guess('Bolt', {}, [side])).toBe(id('transport'));
    });
  });

  describe('2. a known chain', () => {
    it('files a chain under its default category with no history', () => {
      expect(guess('Bolt')).toBe(id('transport'));
      expect(guess('Rimi', { mcc: '5812' })).toBe(id('groceries'));
    });
  });

  describe('3. the merchant category code', () => {
    it('comes before a named category and everyday words', () => {
      expect(guess('Corner coffee', { mcc: '5411' })).toBe(id('groceries'));
    });
  });

  describe('4. a category named in the text', () => {
    it('finds default categories and your own', () => {
      const own: Category = {
        id: 'mine',
        name: 'Cat food',
        group: 'Home',
        kind: 'expense',
        archived: false,
      };
      expect(guess('Groceries')).toBe(id('groceries'));
      expect(guess('Weekly eating out')).toBe(id('eatingOut'));
      expect(guess('Cat food', {}, [], [...categories, own])).toBe('mine');
    });

    it('comes before everyday words', () => {
      expect(guess('Coffee for fun')).toBe(id('fun'));
    });
  });

  describe('5. everyday words', () => {
    it.each([
      ['Coffee', 'eatingOut'],
      ['Lunch with Ana', 'eatingOut'],
      ['Таксі додому', 'transport'],
      ['Піцу', 'eatingOut'],
      ['Pharmacy', 'health'],
      ['Аптека', 'health'],
      ['Birthday gift', 'gifts'],
    ] as const)('guesses %j', (payee, key) => {
      expect(guess(payee)).toBe(id(key));
    });
  });

  describe('only active categories of the right kind', () => {
    it('looks only among income categories for income', () => {
      expect(guess('Salary', { kind: 'income' })).toBe(id('salary'));
      expect(guess('Refund', { kind: 'income' })).toBe(id('otherIncome'));
      expect(guess('Coffee', { kind: 'income' })).toBeNull();
      expect(guess('Bolt', { kind: 'income', mcc: '4121' })).toBeNull();
      expect(guess('Coffee', { kind: 'income' }, [tx('Coffee', id('eatingOut'))])).toBeNull();
    });

    it('never guesses an archived category, at any step', () => {
      const without = (key: Parameters<typeof id>[0]) =>
        categories.map((category) =>
          category.id === id(key) ? { ...category, archived: true } : category,
        );
      expect(guess('Coffee', {}, [tx('Coffee', id('eatingOut'))], without('eatingOut'))).toBe(null);
      expect(guess('Bolt', {}, [], without('transport'))).toBeNull();
      expect(guess('Shop', { mcc: '5411' }, [], without('groceries'))).toBeNull();
      expect(guess('Groceries', {}, [], without('groceries'))).toBeNull();
    });

    it('falls through to the next step when one points to an unusable category', () => {
      const archivedFun = categories.map((category) =>
        category.id === id('fun') ? { ...category, archived: true } : category,
      );
      expect(guess('Coffee', {}, [tx('Coffee', id('fun'))], archivedFun)).toBe(id('eatingOut'));
    });
  });

  it('guesses nothing for unknown or empty text', () => {
    expect(guess('Kavun')).toBeNull();
    expect(guess('')).toBeNull();
  });

  it('answers quickly once built over a large history', () => {
    const history = Array.from({ length: 20_000 }, (_, at) =>
      tx(`Payee ${at % 2_000}`, id('fun'), `2026-${String((at % 12) + 1).padStart(2, '0')}-01`),
    );
    const guesser = categoryGuesser(history, categories);
    const started = Date.now();
    for (let at = 0; at < 2_000; at++) guesser({ payee: `Payee ${at}`, kind: 'expense' });
    expect(Date.now() - started).toBeLessThan(100);
  });
});
