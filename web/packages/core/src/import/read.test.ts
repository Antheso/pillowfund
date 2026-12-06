import { describe, expect, it } from 'vitest';
import type { ImportPreset } from '../model/types.ts';
import { utf8Bytes as bytes } from './decode.ts';
import { importFormats } from './presets.ts';
import { maxFileBytes, readFile, readRows } from './read.ts';

const formats = importFormats([]);

const revolutCsv = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-02 08:15:02,2026-11-03 10:01:44,Coffee Corner,-3.2,0,EUR,COMPLETED,96.8
CARD_PAYMENT,Current,2026-11-03 12:00:00,,Book Nook,-12.99,0,EUR,PENDING,
CARD_PAYMENT,Current,2026-11-05 10:00:00,2026-11-05 10:00:00,Bad Row,abc,0,EUR,COMPLETED,26.3
`;

describe('readFile', () => {
  it('reads a recognized file', () => {
    const result = readFile(bytes(revolutCsv), formats);
    if (result.kind !== 'read') throw new Error(result.kind);
    expect(result.format.id).toBe('revolut');
    expect(result.rows.map((row) => row.text)).toEqual(['Coffee Corner']);
    expect(result.skipped).toBe(1);
    expect(result.invalidRows).toEqual([3]);
    expect(result.balances).toEqual([]);
    expect(result.pending.map((row) => row.text)).toEqual(['Book Nook']);
  });

  it('collects the balances a file states, counting their rows as skipped', () => {
    const swedbank = `"Account No","","Date","Beneficiary","Details","Amount","Currency","D/K","Record ID",
"LT001234","10","2026-11-01","","Opening balance","500.00","EUR","K","",
"LT001234","20","2026-11-02","Shop","","24.80","EUR","D","1",
`;
    const result = readFile(bytes(swedbank), formats);
    if (result.kind !== 'read') throw new Error(result.kind);
    expect(result.balances).toEqual([{ date: '2026-10-31', balance: 50000, currency: 'EUR' }]);
    expect(result.skipped).toBe(1);
  });

  it('hands back an unknown file for mapping', () => {
    const result = readFile(bytes('Data;Suma\n29.12.2026;-3,20\n'), formats);
    expect(result).toEqual({
      kind: 'unrecognized',
      header: ['Data', 'Suma'],
      cells: [['29.12.2026', '-3,20']],
    });
  });

  it('prefers a user preset over a bundled format for the same header', () => {
    const header = revolutCsv.split('\n')[0]?.split(',') ?? [];
    const preset: ImportPreset = {
      id: 'preset:mine',
      name: 'Mine',
      header,
      columns: { date: 2, payee: 4, amount: 5 },
      dateFormat: 'YYYY-MM-DD',
      decimalSeparator: '.',
      currency: 'EUR',
    };
    const result = readFile(bytes(revolutCsv), importFormats([preset]));
    expect(result.kind === 'read' && result.format.id).toBe('preset:mine');
  });

  it('stops on empty, oversized and binary files', () => {
    expect(readFile(bytes(''), formats)).toEqual({ kind: 'problem', problem: 'empty' });
    expect(readFile(bytes('Date,Amount\n'), formats)).toEqual({
      kind: 'problem',
      problem: 'empty',
    });
    expect(readFile(new Uint8Array(maxFileBytes + 1), formats)).toEqual({
      kind: 'problem',
      problem: 'tooLarge',
    });
    expect(readFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00]), formats)).toEqual({
      kind: 'problem',
      problem: 'unreadable',
    });
  });

  it('stops on too many rows', () => {
    const many = `Date,Amount\n${'2026-11-02,1\n'.repeat(20_001)}`;
    expect(readFile(bytes(many), formats)).toEqual({ kind: 'problem', problem: 'tooLarge' });
  });
});

describe('readRows', () => {
  it('re-reads cells with another format, as the Map step does', () => {
    const result = readFile(bytes('Data;Suma;Gavėjas\n29.12.2026;-3,20;Kavinė\n'), formats);
    if (result.kind !== 'unrecognized') throw new Error(result.kind);
    const preset: ImportPreset = {
      id: 'preset:x',
      name: 'X',
      header: result.header,
      columns: { date: 0, amount: 1, payee: 2 },
      dateFormat: 'DD.MM.YYYY',
      decimalSeparator: ',',
      currency: 'EUR',
    };
    const [format] = importFormats([preset]);
    if (!format) throw new Error('no format');
    expect(readRows(format, result.header, result.cells).rows).toMatchObject([
      { date: '2026-12-29', amount: -320, text: 'Kavinė' },
    ]);
  });
});
