import { describe, expect, it } from 'vitest';
import { currencies, defaultCurrency } from './currency.ts';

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
