import { describe, expect, it } from 'vitest';
import type { Account } from '../model/types.ts';
import { fileBalance, startingPointOffer } from './balance.ts';
import type { ImportRow } from './types.ts';

const row = (date: string, amount: number, balance?: number, currency = 'EUR'): ImportRow => ({
  date,
  amount,
  currency,
  text: 'Shop',
  key: `${date}${amount}`,
  ...(balance !== undefined && { balance }),
});

describe('fileBalance', () => {
  it('is the balance after the last transaction, at the end of the latest day', () => {
    const oldestFirst = [row('2026-11-02', -320, 9680), row('2026-11-03', -5000, 4680)];
    expect(fileBalance(oldestFirst, [], 'EUR')).toEqual({ date: '2026-11-03', balance: 4680 });
    expect(fileBalance([...oldestFirst].reverse(), [], 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 4680,
    });
  });

  it('follows the balances when the file order and the dates disagree', () => {
    // Started on Nov 2 but completed after the Nov 3 row, so its balance comes last.
    const rows = [row('2026-11-03', -1000, 9000), row('2026-11-02', -500, 8500)];
    expect(fileBalance(rows, [], 'EUR')).toEqual({ date: '2026-11-03', balance: 8500 });
  });

  it('falls back to the newest end of the file when the balances repeat', () => {
    const rows = [
      row('2026-11-01', 1000, 10000),
      row('2026-11-02', -1000, 9000),
      row('2026-11-03', 1000, 10000),
    ];
    expect(fileBalance(rows, [], 'EUR')).toEqual({ date: '2026-11-03', balance: 10000 });
    expect(fileBalance([...rows].reverse(), [], 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 10000,
    });
  });

  it('gives up when one day holds an ambiguous order', () => {
    const rows = [row('2026-11-03', 1000, 10000), row('2026-11-03', 1000, 10000)];
    expect(fileBalance(rows, [], 'EUR')).toBeNull();
  });

  it('counts only rows in the account currency', () => {
    const rows = [row('2026-11-02', -320, 9680), row('2026-11-04', -100, 500, 'USD')];
    expect(fileBalance(rows, [], 'EUR')).toEqual({ date: '2026-11-02', balance: 9680 });
    expect(fileBalance([row('2026-11-02', -320, 9680, '')], [], 'EUR')).toEqual({
      date: '2026-11-02',
      balance: 9680,
    });
  });

  it('uses a balance the file states, and the latest when there are several', () => {
    const stated = { date: '2026-10-31', balance: 50000 };
    expect(fileBalance([row('2026-11-02', -320)], [stated], 'EUR')).toEqual(stated);
    expect(fileBalance([row('2026-11-02', -320, 9680)], [stated], 'EUR')).toEqual({
      date: '2026-11-02',
      balance: 9680,
    });
  });

  it('is nothing when the file says no balance', () => {
    expect(fileBalance([row('2026-11-02', -320)], [], 'EUR')).toBeNull();
    expect(fileBalance([], [], 'EUR')).toBeNull();
  });
});

describe('startingPointOffer', () => {
  const account: Account = {
    id: 'rev',
    name: 'Revolut',
    type: 'checking',
    currency: 'EUR',
    openingBalance: 100000,
    openingDate: '2026-11-01',
    archived: false,
  };

  it('offers a balance from on or after the starting date that differs from it', () => {
    const point = { date: '2026-11-03', balance: 4680 };
    expect(startingPointOffer(account, point)).toEqual(point);
    expect(startingPointOffer(account, { date: '2026-11-01', balance: 4680 })).toEqual({
      date: '2026-11-01',
      balance: 4680,
    });
  });

  it('offers nothing for an older point, the same point, or no point', () => {
    expect(startingPointOffer(account, { date: '2026-10-31', balance: 4680 })).toBeNull();
    expect(startingPointOffer(account, { date: '2026-11-01', balance: 100000 })).toBeNull();
    expect(startingPointOffer(account, null)).toBeNull();
  });
});
