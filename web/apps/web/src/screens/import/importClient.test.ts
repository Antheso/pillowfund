import { describe, expect, it } from 'vitest';
import { defaultCategories, type ImportPreset } from '@pillowfund/core';
import { draftImportRows, readImport, rereadImport } from './importClient';
import { bytes, revolutCsv, unknownCsv } from './testFiles';

const preset: ImportPreset = {
  id: 'preset:test',
  name: 'My bank',
  header: ['Data', 'Gavėjas', 'Suma', 'Paskirtis'],
  columns: { date: 0, payee: 1, amount: 2, note: 3 },
  dateFormat: 'DD.MM.YYYY',
  decimalSeparator: ',',
};

describe('importClient', () => {
  it('reads a recognized file and names its format instead of sending it', async () => {
    const result = await readImport(bytes(revolutCsv), []);
    expect(result).toMatchObject({ kind: 'read', formatId: 'revolut', skipped: 1 });
    expect(result).not.toHaveProperty('format');
    if (result.kind === 'read')
      expect(result.rows.map((row) => row.text)).toEqual(['Coffee Corner', 'Green Grocer']);
  });

  it('hands back an unknown file for mapping, then re-reads it with a preset', async () => {
    const result = await readImport(bytes(unknownCsv), []);
    expect(result.kind).toBe('unrecognized');
    if (result.kind !== 'unrecognized') return;
    const reread = await rereadImport(result.header, result.cells, preset);
    expect(reread.formatId).toBe('preset:test');
    expect(reread.rows.map((row) => row.amount)).toEqual([-480, -1520, 125000]);
    expect(reread).not.toHaveProperty('format');
  });

  it('reports problems', async () => {
    expect(await readImport(new Uint8Array(), [])).toEqual({ kind: 'problem', problem: 'empty' });
  });

  it('drafts rows', async () => {
    const result = await readImport(bytes(revolutCsv), []);
    if (result.kind !== 'read') throw new Error('not read');
    const drafts = await draftImportRows(
      {
        formatId: result.formatId,
        rows: result.rows,
        accountCurrency: 'EUR',
        existing: [],
      },
      { rules: [], categories: defaultCategories('en'), history: [] },
    );
    expect(drafts.map((draft) => draft.include)).toEqual([true, true]);
    expect(drafts.map((draft) => [draft.payee, draft.categoryId])).toEqual([
      ['Coffee Corner', 'default:eatingOut'],
      ['Green Grocer', 'default:groceries'],
    ]);
  });
});
