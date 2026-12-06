import { describe, expect, it } from 'vitest';
import { parseCsv } from '../csv.ts';
import { swedbankLt } from './swedbank.ts';
import { readWith } from './testing.ts';

const csv = `"Account No","","Date","Beneficiary","Details","Amount","Currency","D/K","Record ID","Code","Reference No","Doc. No","Code in payer IS","Client code","Originator","Beneficiary party",
"LT001234","10","2026-11-01","","Opening balance","500.00","EUR","K","","AS","","",
"LT001234","20","2026-11-02","RIMI LIETUVA 01234 VILNIUS","PIRKINYS 000000******0000 2026.11.01 24.80 EUR (000000) RIMI LIETUVA 01234 VILNIUS","24.80","EUR","D","2026110200000001","K","","","",
"LT001234","20","2026-11-03","Example Employer UAB","Salary for October","2400.00","EUR","K","2026110300000002","MK","","DOC-1","","","Example Employer UAB","",
"LT001234","20","2026-11-04","","Bank fee","1.50","EUR","D","","K","","",
"LT001234","82","2026-11-30","","Turnover","2424.80","EUR","","","","","",
`;

describe('swedbankLt', () => {
  const read = readWith(swedbankLt, csv);

  it('recognizes the header and imports transaction rows only', () => {
    expect(read.matches).toBe(true);
    expect(read.kinds).toEqual(['balance', 'row', 'row', 'row', 'skip']);
  });

  it('reads the opening balance as the balance at the end of the day before', () => {
    const [header = [], opening = []] = parseCsv(csv);
    expect(swedbankLt.read(opening, header)).toEqual({
      kind: 'balance',
      stated: { date: '2026-10-31', balance: 50000, currency: 'EUR' },
    });
    const overdrawn = opening.map((cell) => (cell === 'K' ? 'D' : cell));
    expect(swedbankLt.read(overdrawn, header)).toMatchObject({ stated: { balance: -50000 } });
    const unsigned = opening.map((cell) => (cell === 'K' ? '' : cell));
    expect(swedbankLt.read(unsigned, header)).toEqual({ kind: 'skip' });
  });

  it('takes the sign from D/K and keys rows by Record ID', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-02',
      amount: -2480,
      currency: 'EUR',
      text: 'RIMI LIETUVA 01234 VILNIUS',
      key: '2026110200000001',
    });
    expect(read.rows[1]).toMatchObject({ amount: 240000, key: '2026110300000002' });
  });

  it('keeps details as a note unless they repeat a card payment', () => {
    expect(read.rows[0]?.note).toBeUndefined();
    expect(read.rows[1]?.note).toBe('Salary for October');
  });

  it('falls back to the details for the payee, and to a content key without a Record ID', () => {
    expect(read.rows[2]).toMatchObject({ text: 'Bank fee', amount: -150 });
    expect(read.rows[2]?.note).toBeUndefined();
    expect(read.rows[2]?.key).toBe(['2026-11-04', 'D', '1.50', 'Bank fee'].join('\u001f'));
  });
});
