import { describe, expect, it } from 'vitest';
import { parseCsv } from '../csv.ts';
import { revolut } from './revolut.ts';
import { readWith } from './testing.ts';

const csv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-03 10:01:44,Coffee Corner,-3.2,0,EUR,COMPLETED,96.8
TRANSFER,Current,2026-11-02 09:00:00,2026-11-02 09:00:01,To EUR Savings,-50,0,EUR,COMPLETED,46.8
TRANSFER,Savings,2026-11-02 09:00:00,2026-11-02 09:00:01,From EUR Current,50,0,EUR,COMPLETED,150
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Book Nook,-12.99,0,EUR,PENDING,
EXCHANGE,Current,2026-11-04 18:30:10,2026-11-04 18:30:10,Exchanged to PLN,-20,0.5,EUR,COMPLETED,26.3
CARD_PAYMENT,Current,2026-11-05 10:00:00,2026-11-05 10:00:00,Bad Row,abc,0,EUR,COMPLETED,26.3
`;

describe('revolut', () => {
  const read = readWith(revolut, csv);

  it('recognizes the header', () => {
    expect(read.matches).toBe(true);
    expect(revolut.matches(['Date', 'Amount'])).toBe(false);
  });

  it('imports completed rows only, and flags rows it cannot read', () => {
    expect(read.kinds).toEqual(['row', 'row', 'row', 'pending', 'row', 'invalid']);
  });

  it('reads a card payment', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-02',
      amount: -320,
      currency: 'EUR',
      text: 'Coffee Corner',
      group: 'Current',
      balance: 9680,
      key: ['2026-11-02 08:15:02', 'Coffee Corner', '-3.2', '0', '96.8', 'Current'].join('\u001f'),
    });
  });

  it('keeps the balance after each row, and none when the cell is empty', () => {
    expect(read.rows.map((row) => row.balance)).toEqual([9680, 4680, 15000, 2630]);
    const blank = readWith(revolut, csv.replace(',COMPLETED,96.8', ',COMPLETED,'));
    expect(blank.rows[0]).not.toHaveProperty('balance');
  });

  it('reads a pending row as pending, and skips reverted and declined ones', () => {
    const [header = [], , , , pending = []] = parseCsv(csv);
    expect(revolut.read(pending, header)).toMatchObject({
      kind: 'pending',
      row: { date: '2026-11-03', amount: -1299, group: 'Current' },
    });
    const reverted = pending.map((cell) => (cell === 'PENDING' ? 'REVERTED' : cell));
    expect(revolut.read(reverted, header)).toEqual({ kind: 'skip' });
  });

  it('takes the fee off the amount', () => {
    expect(read.rows[3]?.amount).toBe(-2050);
  });

  it('hints at transfers and splits by product', () => {
    expect(read.rows[1]).toMatchObject({ group: 'Current', hints: { transfer: true } });
    expect(read.rows[2]).toMatchObject({
      group: 'Savings',
      amount: 5000,
      hints: { transfer: true },
    });
    expect(read.rows[0]?.hints).toBeUndefined();
  });
});
