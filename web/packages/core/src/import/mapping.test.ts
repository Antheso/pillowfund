import { describe, expect, it } from 'vitest';
import { guessMapping, mappingPreset, mappingProblems, type Mapping } from './mapping.ts';
import { parseCsv } from './csv.ts';

/** A bank no format knows: semicolons, comma decimals, day-first dates. */
export const unknownCsv = `Data;Gavėjas;Suma;Paskirtis
29.11.2026;Duonos namai;-4,80;Kortelės operacija
30.11.2026;Knygynas;-15,20;
01.12.2026;Darbdavys;1250,00;Atlyginimas
`;

const englishCsv = `Booking date,Description,Reference,Balance,Amount
2026-11-29,Corner Bakery,REF 1029,1204.20,-4.80
2026-11-30,Book Nook,REF 1030,1189.00,-15.20
2026-12-01,Employer,REF 1031,"2,439.00","1,250.00"
`;

function split(text: string) {
  const [header = [], ...cells] = parseCsv(text);
  return { header, cells };
}

const mapping: Mapping = {
  date: 0,
  amount: 2,
  payee: 1,
  note: null,
  dateFormat: 'DD.MM.YYYY',
  decimalSeparator: ',',
  currency: 'EUR',
  remember: true,
};

describe('guessMapping', () => {
  it('reads a semicolon file with comma decimals and day-first dates', () => {
    const { header, cells } = split(unknownCsv);
    expect(guessMapping(header, cells, 'EUR')).toEqual({
      date: 0,
      amount: 2,
      payee: 1,
      note: null,
      dateFormat: 'DD.MM.YYYY',
      decimalSeparator: ',',
      currency: 'EUR',
      remember: true,
    });
  });

  it('prefers a column named like an amount over another numeric one', () => {
    const { header, cells } = split(englishCsv);
    expect(guessMapping(header, cells, 'UAH')).toMatchObject({
      date: 0,
      amount: 4,
      payee: 1,
      dateFormat: 'YYYY-MM-DD',
      decimalSeparator: '.',
      currency: 'UAH',
    });
  });

  it('leaves what it cannot tell to the user', () => {
    expect(guessMapping(['x', 'y'], [['hello', 'world']], 'EUR')).toMatchObject({
      date: null,
      amount: null,
      payee: 0,
    });
  });
});

describe('mappingProblems', () => {
  it('asks for every required column and a currency', () => {
    expect(
      mappingProblems({ ...mapping, date: null, amount: null, payee: null, currency: null }),
    ).toEqual({ date: 'required', amount: 'required', payee: 'required', currency: 'required' });
  });

  it('flags two fields on one column', () => {
    expect(mappingProblems({ ...mapping, payee: 0 })).toEqual({ date: 'same', payee: 'same' });
    expect(mappingProblems(mapping)).toEqual({});
  });
});

describe('mappingPreset', () => {
  it('names the preset after the file and keeps the header', () => {
    const header = ['Data', 'Gavėjas', 'Suma'];
    expect(mappingPreset('preset:1', 'my-bank_2026-11-01_2026-11-30.csv', header, mapping)).toEqual(
      {
        id: 'preset:1',
        name: 'my-bank',
        header,
        columns: { date: 0, amount: 2, payee: 1 },
        dateFormat: 'DD.MM.YYYY',
        decimalSeparator: ',',
        currency: 'EUR',
      },
    );
    expect(mappingPreset('preset:1', '2026-11.csv', header, { ...mapping, note: 3 })).toMatchObject(
      { name: '2026-11', columns: { note: 3 } },
    );
  });
});
