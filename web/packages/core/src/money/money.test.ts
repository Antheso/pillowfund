import { describe, expect, it } from 'vitest';
import { currencies } from './currency.ts';
import {
  amountInputText,
  formatMoney,
  formatUnsupportedMoney,
  isCents,
  parseMoney,
  readAmount,
} from './money.ts';

// Intl output uses non-breaking spaces (U+00A0) in Ukrainian; spell them out to be exact.
const nbsp = ' ';
const minus = '−';

describe('isCents', () => {
  it('accepts integers, including negative amounts', () => {
    expect(isCents(1250)).toBe(true);
    expect(isCents(-2000)).toBe(true);
    expect(isCents(0)).toBe(true);
  });

  it('rejects fractions and non-finite numbers', () => {
    expect(isCents(12.5)).toBe(false);
    expect(isCents(Number.NaN)).toBe(false);
    expect(isCents(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isCents(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });
});

describe('formatMoney', () => {
  it.each([
    [124050, 'EUR', 'en', '€1,240.50'],
    [-320, 'EUR', 'en', `${minus}€3.20`],
    [5, 'EUR', 'en', '€0.05'],
    [0, 'EUR', 'en', '€0.00'],
    [124050, 'EUR', 'uk', `1${nbsp}240,50${nbsp}€`],
    [-320, 'EUR', 'uk', `${minus}3,20${nbsp}€`],
    [124050, 'UAH', 'en', '₴1,240.50'],
    [-320, 'UAH', 'en', `${minus}₴3.20`],
    [124050, 'UAH', 'uk', `1${nbsp}240,50${nbsp}₴`],
    [-320, 'UAH', 'uk', `${minus}3,20${nbsp}₴`],
  ] as const)('formats %i %s in %s as %s', (cents, currency, locale, expected) => {
    expect(formatMoney(cents, currency, locale)).toBe(expected);
  });

  it('shows a plus for positive amounts when asked, but never on zero', () => {
    expect(formatMoney(240000, 'EUR', 'en', { sign: 'always' })).toBe('+€2,400.00');
    expect(formatMoney(240000, 'UAH', 'uk', { sign: 'always' })).toBe(`+2${nbsp}400,00${nbsp}₴`);
    expect(formatMoney(-640, 'EUR', 'en', { sign: 'always' })).toBe(`${minus}€6.40`);
    expect(formatMoney(0, 'EUR', 'en', { sign: 'always' })).toBe('€0.00');
  });

  it('rounds to whole units for summaries', () => {
    expect(formatMoney(124000, 'EUR', 'en', { wholeUnits: true })).toBe('€1,240');
    expect(formatMoney(2050, 'EUR', 'en', { wholeUnits: true })).toBe('€21');
    expect(formatMoney(124000, 'UAH', 'uk', { wholeUnits: true })).toBe(`1${nbsp}240${nbsp}₴`);
  });

  it('never shows a minus on an amount that rounds to zero', () => {
    expect(formatMoney(-40, 'EUR', 'en', { wholeUnits: true })).toBe('€0');
  });

  it('formats the largest safe amount exactly', () => {
    expect(formatMoney(Number.MAX_SAFE_INTEGER, 'EUR', 'en')).toBe('€90,071,992,547,409.91');
  });

  it('keeps formatters for different currencies apart', () => {
    expect(formatMoney(100, 'EUR', 'en')).toBe('€1.00');
    expect(formatMoney(100, 'UAH', 'en')).toBe('₴1.00');
    expect(formatMoney(100, 'EUR', 'en')).toBe('€1.00');
  });
});

describe('formatUnsupportedMoney', () => {
  it.each([
    [124050, 'USD', 'en', '$1,240.50'],
    [-320, 'PLN', 'en', `${minus}zł${nbsp}3.20`],
    [-320, 'USD', 'uk', `${minus}3,20${nbsp}$`],
  ] as const)('formats %i %s in %s as %s', (cents, code, locale, expected) => {
    expect(formatUnsupportedMoney(cents, code, locale)).toBe(expected);
  });

  it('shows a plus for positive amounts when asked, but never on zero', () => {
    expect(formatUnsupportedMoney(320, 'USD', 'en', { sign: 'always' })).toBe('+$3.20');
    expect(formatUnsupportedMoney(0, 'USD', 'en', { sign: 'always' })).toBe('$0.00');
  });

  it('shows the amount without a currency when the code is not one', () => {
    expect(formatUnsupportedMoney(-320, 'EURO', 'en')).toBe(`${minus}¤3.20`);
    expect(formatUnsupportedMoney(-320, '', 'en')).toBe(`${minus}¤3.20`);
  });
});

describe('parseMoney', () => {
  it.each([
    ['12', 1200],
    ['12.50', 1250],
    ['12,50', 1250],
    ['12,5', 1250],
    ['0,05', 5],
    ['.50', 50],
    ['12.', 1200],
    ['1,240', 124000],
    ['1.240', 124000],
    ['1,240.50', 124050],
    ['1.240,50', 124050],
    ['1 240,50', 124050],
    [`1${nbsp}240,50`, 124050],
    ['1,240,000', 124000000],
    ['12.345', 1234500],
    ['€12', 1200],
    ['12 €', 1200],
    ['EUR 12', 1200],
    ['₴120', 12000],
    ['120 ₴', 12000],
    ['120 грн', 12000],
    ['120 грн.', 12000],
    ['120 ГРН', 12000],
    ['UAH 1 240,50', 124050],
    ['-3.20', -320],
    [`${minus}3,20`, -320],
    ['-€3.20', -320],
    ['+5', 500],
    ['  7  ', 700],
    ['-0', 0],
  ])('reads %j as %i cents', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each([
    [''],
    ['abc'],
    ['12 coffee'],
    ['1e5'],
    ['.'],
    ['12.3456'],
    ['1.240.50'],
    ['1.240,500'],
    ['1,2.50'],
    ['12,50,30'],
    ['--3'],
    ['3-'],
    ['99999999999999999'],
    // Unsupported currencies: rejected, never read as a number in the account's currency.
    ['120 zł'],
    ['$5'],
    ['PLN 120'],
  ])('rejects %j', (input) => {
    expect(parseMoney(input)).toBeNull();
  });

  it('round-trips with formatMoney', () => {
    for (const cents of [0, 5, 1250, -320, 124050, 999999999]) {
      for (const currency of currencies) {
        expect(parseMoney(formatMoney(cents, currency, 'en'))).toBe(cents);
        expect(parseMoney(formatMoney(cents, currency, 'uk'))).toBe(cents);
      }
    }
  });
});

describe('amountInputText', () => {
  it('writes cents as plain editable text and reads back the same', () => {
    expect(amountInputText(125050, 'en')).toBe('1250.50');
    expect(amountInputText(125050, 'uk')).toBe('1250,50');
    expect(amountInputText(-320, 'en')).toBe('-3.20');
    expect(amountInputText(5, 'en')).toBe('0.05');
    for (const cents of [1, 99, 100, 125050, 9_007_199_254_740_991]) {
      for (const locale of ['en', 'uk'] as const) {
        expect(parseMoney(amountInputText(cents, locale))).toBe(cents);
      }
    }
  });
});

describe('readAmount', () => {
  it('reads what was typed into cents', () => {
    expect(readAmount('12,50')).toEqual({ kind: 'amount', cents: 1250 });
    expect(readAmount(' €1 240.50 ')).toEqual({ kind: 'amount', cents: 124050 });
    expect(readAmount('0')).toEqual({ kind: 'amount', cents: 0 });
  });

  it('reports an empty field as required and anything else unreadable as invalid', () => {
    expect(readAmount('')).toEqual({ kind: 'required' });
    expect(readAmount('   ')).toEqual({ kind: 'required' });
    expect(readAmount('12 zł')).toEqual({ kind: 'invalid' });
    expect(readAmount('coffee')).toEqual({ kind: 'invalid' });
  });
});
