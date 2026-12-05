import { describe, expect, it } from 'vitest';
import { checkCurrency, groupsOf } from './currency.ts';
import type { ImportRow } from './types.ts';

const row = (currency: string, group?: string): ImportRow => ({
  date: '2026-11-02',
  amount: -100,
  currency,
  text: 'x',
  key: 'k',
  ...(group !== undefined && { group }),
});

describe('checkCurrency', () => {
  it('is fine when rows are in the account currency, even mixed with others', () => {
    expect(checkCurrency([row('EUR')], 'EUR')).toEqual({ kind: 'ok' });
    expect(checkCurrency([row('EUR'), row('PLN'), row('UAH')], 'EUR')).toEqual({ kind: 'ok' });
  });

  it('asks when the file does not say', () => {
    expect(checkCurrency([row(''), row('')], 'EUR')).toEqual({ kind: 'unknown' });
  });

  it('stops on a file in the other supported currency', () => {
    expect(checkCurrency([row('UAH'), row('PLN')], 'EUR')).toEqual({
      kind: 'mismatch',
      fileCurrency: 'UAH',
    });
  });

  it('stops on a file in an unsupported currency, naming it', () => {
    expect(checkCurrency([row('PLN'), row('PLN')], 'EUR')).toEqual({
      kind: 'unsupported',
      code: 'PLN',
    });
  });
});

describe('groupsOf', () => {
  it('lists groups in file order, once each', () => {
    expect(groupsOf([row('EUR', 'Current'), row('EUR', 'Savings'), row('EUR', 'Current')])).toEqual(
      ['Current', 'Savings'],
    );
    expect(groupsOf([row('EUR')])).toEqual([]);
  });
});
