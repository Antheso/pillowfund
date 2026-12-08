import { describe, expect, it } from 'vitest';
import type { Account } from '../model/types.ts';
import { fileBalance, startAccountFrom, startingPointOffer } from './balance.ts';
import { monobank } from './formats/monobank.ts';
import { swedbankLt } from './formats/swedbank.ts';
import { utf8Bytes } from './decode.ts';
import { readFile } from './read.ts';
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
    expect(fileBalance({ rows: oldestFirst, stated: [] }, 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 4680,
    });
    expect(fileBalance({ rows: [...oldestFirst].reverse(), stated: [] }, 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 4680,
    });
  });

  it('follows the balances when the file order and the dates disagree', () => {
    // Started on Nov 2 but completed after the Nov 3 row, so its balance comes last.
    const rows = [row('2026-11-03', -1000, 9000), row('2026-11-02', -500, 8500)];
    expect(fileBalance({ rows: rows, stated: [] }, 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 8500,
    });
  });

  it('falls back to the newest end of the file when the balances repeat', () => {
    const rows = [
      row('2026-11-01', 1000, 10000),
      row('2026-11-02', -1000, 9000),
      row('2026-11-03', 1000, 10000),
    ];
    expect(fileBalance({ rows: rows, stated: [] }, 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 10000,
    });
    expect(fileBalance({ rows: [...rows].reverse(), stated: [] }, 'EUR')).toEqual({
      date: '2026-11-03',
      balance: 10000,
    });
  });

  it('gives up when one day holds an ambiguous order', () => {
    const rows = [row('2026-11-03', 1000, 10000), row('2026-11-03', 1000, 10000)];
    expect(fileBalance({ rows: rows, stated: [] }, 'EUR')).toBeNull();
  });

  it('counts only rows in the account currency', () => {
    const rows = [row('2026-11-02', -320, 9680), row('2026-11-04', -100, 500, 'USD')];
    expect(fileBalance({ rows: rows, stated: [] }, 'EUR')).toEqual({
      date: '2026-11-02',
      balance: 9680,
    });
    expect(fileBalance({ rows: [row('2026-11-02', -320, 9680, '')], stated: [] }, 'EUR')).toEqual({
      date: '2026-11-02',
      balance: 9680,
    });
  });

  it('uses a balance the file states, and the latest when there are several', () => {
    const stated = { date: '2026-10-31', balance: 50000, currency: 'EUR' };
    expect(fileBalance({ rows: [row('2026-11-02', -320)], stated: [stated] }, 'EUR')).toEqual({
      date: '2026-10-31',
      balance: 50000,
    });
    expect(fileBalance({ rows: [row('2026-11-02', -320, 9680)], stated: [stated] }, 'EUR')).toEqual(
      {
        date: '2026-11-02',
        balance: 9680,
      },
    );
  });

  it('counts only stated balances in the account currency', () => {
    const usd = { date: '2026-10-31', balance: 7000, currency: 'USD' };
    const eur = { date: '2026-10-31', balance: 50000, currency: 'EUR' };
    expect(fileBalance({ rows: [], stated: [usd, eur] }, 'EUR')).toEqual({
      date: '2026-10-31',
      balance: 50000,
    });
  });

  it('offers nothing while a payment from on or before that day is still pending', () => {
    const rows = [row('2026-11-02', -320, 9680), row('2026-11-05', -100, 9580)];
    expect(fileBalance({ rows, stated: [], pending: [row('2026-11-03', -50)] }, 'EUR')).toBeNull();
    expect(
      fileBalance({ rows, stated: [], pending: [row('2026-11-06', -50)] }, 'EUR'),
    ).toMatchObject({ date: '2026-11-05' });
    expect(
      fileBalance({ rows, stated: [], pending: [row('2026-11-03', -50, undefined, 'USD')] }, 'EUR'),
    ).toMatchObject({ date: '2026-11-05' });
  });

  it('reads the balance of a newest-first Monobank file and a Swedbank opening balance', () => {
    const read = (csv: string, formats: Parameters<typeof readFile>[1]) => {
      const result = readFile(utf8Bytes(csv), formats);
      if (result.kind !== 'read') throw new Error(result.kind);
      return { rows: result.rows, stated: result.balances, pending: result.pending };
    };
    const mono = `"Date and time",Description,MCC,"Card currency amount, (UAH)","Operation amount","Operation currency","Exchange rate","Commission, (UAH)","Cashback amount, (UAH)",Balance
"04.11.2026 09:00:00",Bakery,5411,-50.0,-50.0,UAH,—,—,—,1429.5
"03.11.2026 14:15:18",Game Store,5816,-520.5,-520.5,UAH,—,—,—,1479.5
"02.11.2026 10:00:00","From EUR card",4829,2000.0,40.0,EUR,50.0,—,—,2000.0
`;
    expect(fileBalance(read(mono, [monobank]), 'UAH')).toEqual({
      date: '2026-11-04',
      balance: 142950,
    });
    const swed = `"Account No","","Date","Beneficiary","Details","Amount","Currency","D/K","Record ID",
"LT001234","10","2026-11-01","","Opening balance","500.00","EUR","K","",
"LT001234","20","2026-11-02","Shop","","24.80","EUR","D","1",
`;
    expect(fileBalance(read(swed, [swedbankLt]), 'EUR')).toEqual({
      date: '2026-10-31',
      balance: 50000,
    });
  });

  it('is nothing when the file says no balance', () => {
    expect(fileBalance({ rows: [row('2026-11-02', -320)], stated: [] }, 'EUR')).toBeNull();
    expect(fileBalance({ rows: [], stated: [] }, 'EUR')).toBeNull();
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

describe('startAccountFrom', () => {
  it('restarts the account from the accepted balance and date, keeping the rest', () => {
    const account: Account = {
      id: 'rev',
      name: 'Revolut',
      type: 'checking',
      currency: 'EUR',
      openingBalance: 100000,
      openingDate: '2026-11-01',
      archived: false,
    };
    expect(startAccountFrom(account, { date: '2026-11-03', balance: 4680 })).toEqual({
      ...account,
      openingBalance: 4680,
      openingDate: '2026-11-03',
    });
  });
});
