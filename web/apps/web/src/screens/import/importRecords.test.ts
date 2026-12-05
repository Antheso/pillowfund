import { describe, expect, it } from 'vitest';
import { maxNoteLength, maxPayeeLength, type ImportDraft } from '@pillowfund/core';
import { importRecords } from './importRecords';

const draft = (text: string, include = true, note?: string): ImportDraft => ({
  row: {
    date: '2026-11-02',
    amount: -320,
    currency: 'EUR',
    text,
    key: text,
    ...(note !== undefined && { note }),
  },
  importHash: `hash-${text}`,
  include,
});

describe('importRecords', () => {
  it('saves the ticked drafts under one import ID', () => {
    const records = importRecords(
      [draft('Coffee Corner'), draft('Book Nook', false), draft('Green Grocer')],
      'account-1',
    );
    expect(records.map((record) => record.payee)).toEqual(['Coffee Corner', 'Green Grocer']);
    expect(records[0]).toMatchObject({
      accountId: 'account-1',
      date: '2026-11-02',
      amount: -320,
      categoryId: null,
      importHash: 'hash-Coffee Corner',
    });
    expect(new Set(records.map((record) => record.importId)).size).toBe(1);
    expect(new Set(records.map((record) => record.id)).size).toBe(2);
  });

  it('trims long text to what the editor allows and leaves out empty notes', () => {
    const [long, empty] = importRecords(
      [draft('x'.repeat(500), true, 'y'.repeat(2000)), draft('Book Nook', true, '  ')],
      'account-1',
    );
    expect(long?.payee).toHaveLength(maxPayeeLength);
    expect(long?.note).toHaveLength(maxNoteLength);
    expect(empty).not.toHaveProperty('note');
  });
});
