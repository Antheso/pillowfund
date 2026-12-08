import { describe, expect, it } from 'vitest';
import { formatMoney } from '../money/money.ts';
import { createI18n } from './i18n.ts';
import { messages } from './messages.ts';
import { detectLocale, intlLocales, locales, type Locale } from './locale.ts';

type Tree = { readonly [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') result.set(path, value);
    else for (const [inner, text] of flatten(value, path)) result.set(inner, text);
  }
  return result;
}

const pluralSuffix = /_(zero|one|two|few|many|other)$/;
const placeholders = (text: string) => [...text.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort();

describe('messages', () => {
  const english = flatten(messages.en);
  const baseKeys = (locale: Locale) =>
    new Set([...flatten(messages[locale]).keys()].map((key) => key.replace(pluralSuffix, '')));

  it.each(locales)('%s has exactly the English keys', (locale) => {
    expect(baseKeys(locale)).toEqual(baseKeys('en'));
  });

  it.each(locales)("%s plurals have exactly the language's plural forms", (locale) => {
    const categories = new Intl.PluralRules(intlLocales[locale]).resolvedOptions().pluralCategories;
    const plurals = new Map<string, string[]>();
    for (const key of flatten(messages[locale]).keys()) {
      const match = pluralSuffix.exec(key);
      if (!match) continue;
      const base = key.replace(pluralSuffix, '');
      plurals.set(base, [...(plurals.get(base) ?? []), match[1] ?? '']);
    }
    for (const forms of plurals.values()) expect(forms.sort()).toEqual([...categories].sort());
  });

  it.each(locales)('%s uses the same {{placeholders}} as English', (locale) => {
    for (const [key, text] of flatten(messages[locale])) {
      const englishText = english.get(key) ?? english.get(key.replace(pluralSuffix, '_other'));
      expect(placeholders(text), key).toEqual(placeholders(englishText ?? ''));
    }
  });

  it.each(locales)('%s follows the copy rules', (locale) => {
    for (const [key, text] of flatten(messages[locale])) {
      expect(text, key).not.toMatch(/!|\bplease\b|\bsuccessfully\b/i);
      expect(text, key).toBe(text.trim());
    }
  });
});

describe('createI18n', () => {
  it('works immediately, with no await', () => {
    expect(createI18n('en').t('nav.home')).toBe('Home');
    expect(createI18n('uk').t('nav.home')).toBe('Головна');
  });

  it('fills in placeholders without escaping (React escapes)', () => {
    const { t } = createI18n('en');
    expect(t('greeting.evening', { name: 'Bohdan & co' })).toBe('Good evening, Bohdan & co');
    expect(t('budget.over', { amount: formatMoney(2000, 'EUR', 'en', { wholeUnits: true }) })).toBe(
      "€20 over, that's okay",
    );
  });

  it('greets a friend when there is no name', () => {
    const { t } = createI18n('uk');
    expect(t('greeting.evening', { name: t('greeting.friend') })).toBe('Добрий вечір, друже');
  });

  it.each([
    [1, '1 операція'],
    [2, '2 операції'],
    [5, '5 операцій'],
    [11, '11 операцій'],
    [21, '21 операція'],
    [22, '22 операції'],
  ])('uses the right Ukrainian plural for %i', (count, expected) => {
    expect(createI18n('uk').t('transactions.count', { count })).toBe(expected);
  });

  it('uses English plurals', () => {
    const { t } = createI18n('en');
    expect(t('transactions.count', { count: 1 })).toBe('1 transaction');
    expect(t('transactions.count', { count: 3 })).toBe('3 transactions');
  });

  it('keeps instances independent', () => {
    const english = createI18n('en');
    const ukrainian = createI18n('uk');
    expect(english.t('nav.settings')).toBe('Settings');
    expect(ukrainian.t('nav.settings')).toBe('Налаштування');
  });
});

describe('detectLocale', () => {
  it.each([
    [['uk-UA', 'en-US'], 'uk'],
    [['ru-UA', 'uk'], 'uk'],
    [['lt-LT', 'en-GB'], 'en'],
    [['UK'], 'uk'],
    [['de-DE'], 'en'],
    [[], 'en'],
  ] as const)('%j → %s', (preferred, expected) => {
    expect(detectLocale(preferred)).toBe(expected);
  });
});
