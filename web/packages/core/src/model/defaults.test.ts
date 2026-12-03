import { describe, expect, it } from 'vitest';
import { locales } from '../i18n/locale.ts';
import { defaultCategories, defaultCategoryId } from './defaults.ts';

describe('defaultCategories', () => {
  it('has the same fixed IDs in every language, so offline devices create the same records', () => {
    const ids = (locale: (typeof locales)[number]) => defaultCategories(locale).map((c) => c.id);
    for (const locale of locales) expect(ids(locale)).toEqual(ids('en'));
  });

  it('has unique IDs', () => {
    const ids = defaultCategories('en').map((category) => category.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('names categories in the vault language', () => {
    const groceries = (locale: (typeof locales)[number]) =>
      defaultCategories(locale).find((c) => c.id === defaultCategoryId('groceries'));
    expect(groceries('en')).toMatchObject({ name: 'Groceries', group: 'Food', kind: 'expense' });
    expect(groceries('uk')).toMatchObject({ name: 'Продукти', group: 'Їжа' });
  });

  it('includes income categories', () => {
    const income = defaultCategories('en').filter((category) => category.kind === 'income');
    expect(income.map((category) => category.id)).toEqual([
      defaultCategoryId('salary'),
      defaultCategoryId('otherIncome'),
    ]);
  });
});
