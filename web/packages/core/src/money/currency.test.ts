import { describe, expect, it } from 'vitest';
import { currencies, currencyMarks, defaultCurrency } from './currency.ts';

describe('currencies', () => {
  // Amounts are stored in hundredths. A currency with other minor units (yen has none)
  // would need changes to formatting and parsing first; this test makes adding one fail loudly.
  it.each(currencies)('%s has two decimal places', (currency) => {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits;
    expect(digits).toBe(2);
  });
});

describe('defaultCurrency', () => {
  it.each([
    [['uk-UA'], 'UAH'],
    [['ru-UA', 'en'], 'UAH'],
    [['en-US', 'uk-UA'], 'UAH'],
    [['uk-Cyrl-UA'], 'UAH'],
    [['uk-ua'], 'UAH'],
    // Language alone doesn't decide: a Ukrainian in Vilnius spends euros.
    [['uk'], 'EUR'],
    [['uk', 'lt-LT'], 'EUR'],
    [['en-GB'], 'EUR'],
    [[], 'EUR'],
  ] as const)('%j → %s', (preferred, expected) => {
    expect(defaultCurrency(preferred)).toBe(expected);
  });
});

describe('currencyMarks', () => {
  it('has the codes, symbols and typed abbreviations of every supported currency', () => {
    expect(currencyMarks()).toEqual(expect.arrayContaining(['EUR', '€', 'UAH', '₴', 'грн']));
  });

  it('lists longer marks first, so a mark is never cut by a shorter one inside it', () => {
    const lengths = currencyMarks().map((mark) => mark.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => b - a));
  });

  it('has no marks of unsupported currencies', () => {
    expect(currencyMarks()).not.toContain('zł');
    expect(currencyMarks()).not.toContain('$');
  });
});
