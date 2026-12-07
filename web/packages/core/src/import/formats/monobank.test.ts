import { describe, expect, it } from 'vitest';
import { bundledFormats } from './index.ts';
import { monobank } from './monobank.ts';
import { readWith } from './testing.ts';

const english = `"Date and time",Description,MCC,"Card currency amount, (UAH)","Operation amount","Operation currency","Exchange rate","Commission, (UAH)","Cashback amount, (UAH)",Balance
"03.11.2026 14:15:18",Game Store,5816,-520.5,-520.5,UAH,—,—,—,1479.5
"02.11.2026 10:00:00","From EUR card",4829,2000.0,40.0,EUR,50.0,—,—,2000.0
"01.11.2026 09:00:00",Broken,5411,—,—,UAH,—,—,—,0
`;

// Positional match: the header's language doesn't matter.
const ukrainian = `"Дата i час операції","Деталі операції",MCC,"Сума в валюті картки (EUR)","Сума в валюті операції",Валюта,Курс,"Сума комісій (EUR)","Сума кешбеку (EUR)","Залишок після операції"
"04.11.2026 08:00:00",Кав'ярня,5814,-3.5,-3.5,EUR,—,—,—,96.5
`;

describe('monobank', () => {
  const read = readWith(monobank, english);

  it('recognizes the header and reads the card currency from it', () => {
    expect(read.matches).toBe(true);
    expect(read.currency).toBe('UAH');
    expect(read.kinds).toEqual(['row', 'row', 'invalid']);
  });

  it('imports the card currency amount, with the MCC as a hint', () => {
    expect(read.rows[0]).toEqual({
      date: '2026-11-03',
      amount: -52050,
      currency: 'UAH',
      text: 'Game Store',
      key: ['03.11.2026 14:15:18', 'Game Store', '-520.5', '1479.5'].join('\u001f'),
      hints: { mcc: '5816' },
      balance: 147950,
    });
  });

  it('keeps the balance after each row', () => {
    expect(read.rows.map((row) => row.balance)).toEqual([147950, 200000]);
    expect(readWith(monobank, ukrainian).rows[0]?.balance).toBe(9650);
  });

  it('hints at transfers between cards', () => {
    expect(read.rows[1]).toMatchObject({ amount: 200000, hints: { mcc: '4829', transfer: true } });
  });

  it('matches a Ukrainian export too', () => {
    const uk = readWith(monobank, ukrainian);
    expect(uk.matches).toBe(true);
    expect(uk.currency).toBe('EUR');
    expect(uk.rows[0]).toMatchObject({ amount: -350, text: "Кав'ярня", currency: 'EUR' });
  });
});

describe('bundledFormats', () => {
  it('has unique IDs, and no two formats claim the same fixture header', () => {
    const ids = bundledFormats.map((format) => format.id);
    expect(new Set(ids).size).toBe(ids.length);
    const header = english.split('\n')[0] ?? '';
    expect(bundledFormats.filter((format) => readWith(format, header).matches)).toEqual([monobank]);
  });
});
