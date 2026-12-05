import { describe, expect, it } from 'vitest';
import { readImport } from './importClient';
import {
  guessMapping,
  hasWork,
  mappingPreset,
  mappingProblems,
  type Mapping,
  type WizardState,
} from './wizardState';
import { bytes, unknownCsv } from './testFiles';

const file = { name: 'statement.csv', header: ['A'], cells: [['1']] };

const englishCsv = `Booking date,Description,Reference,Balance,Amount
2026-11-29,Corner Bakery,REF 1029,1204.20,-4.80
2026-11-30,Book Nook,REF 1030,1189.00,-15.20
2026-12-01,Employer,REF 1031,"2,439.00","1,250.00"
`;

async function split(text: string) {
  const result = await readImport(bytes(text), []);
  if (result.kind !== 'unrecognized')
    throw new Error(`Expected an unknown file, got ${result.kind}`);
  return result;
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

describe('hasWork', () => {
  it('is true once a file is loaded', () => {
    const empty: WizardState = { step: 'upload', accountId: 'a', file: null, problem: null };
    expect(hasWork(empty)).toBe(false);
    expect(hasWork({ step: 'map', accountId: 'a', file, mapping })).toBe(true);
  });
});

describe('guessMapping', () => {
  it('reads a semicolon file with comma decimals and day-first dates', async () => {
    const { header, cells } = await split(unknownCsv);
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

  it('prefers a column named like an amount over another numeric one', async () => {
    const { header, cells } = await split(englishCsv);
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
