import { afterEach, describe, expect, it, vi } from 'vitest';
import { maxNoteLength, maxPayeeLength, type NamedDraft, type Transaction } from '@pillowfund/core';
import { importChanges } from './importRecords';

const importRecords = (drafts: NamedDraft[], accountId: string) =>
  importChanges(drafts, accountId, []).save;

const draft = (text: string, include = true, note?: string, date = '2026-11-02'): NamedDraft => ({
  row: {
    date,
    amount: -320,
    currency: 'EUR',
    text,
    key: text,
    ...(note !== undefined && { note }),
  },
  importHash: `hash-${text}`,
  include,
  match: text.toLowerCase(),
  payee: text,
  resolvedPayee: text,
  categoryId: null,
  categoryChosen: false,
});

describe('when imported rows were added', () => {
  afterEach(() => vi.useRealTimers());
  const stamps = (drafts: NamedDraft[]) =>
    Object.fromEntries(
      importRecords(drafts, 'card').map((record) => [record.payee, record.createdAt]),
    );

  it('stamps rows in time order when the file runs oldest first', () => {
    vi.useFakeTimers({ now: new Date('2026-12-06T09:00:00.000Z') });
    expect(
      stamps([
        draft('Bakery', true, undefined, '2026-11-01'),
        draft('Coffee', true, undefined, '2026-11-02'),
        draft('Lunch', true, undefined, '2026-11-02'),
      ]),
    ).toEqual({
      Bakery: '2026-12-06T09:00:00.000Z',
      Coffee: '2026-12-06T09:00:00.001Z',
      Lunch: '2026-12-06T09:00:00.002Z',
    });
  });

  it('stamps rows in time order when the file runs newest first', () => {
    vi.useFakeTimers({ now: new Date('2026-12-06T09:00:00.000Z') });
    expect(
      stamps([
        draft('Lunch', true, undefined, '2026-11-02'),
        draft('Coffee', true, undefined, '2026-11-02'),
        draft('Bakery', true, undefined, '2026-11-01'),
      ]),
    ).toEqual({
      Bakery: '2026-12-06T09:00:00.000Z',
      Coffee: '2026-12-06T09:00:00.001Z',
      Lunch: '2026-12-06T09:00:00.002Z',
    });
  });
});

describe('importChanges', () => {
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

  it('saves the name and category from Review, falling back to the found name when cleared', () => {
    const [renamed, cleared] = importRecords(
      [
        { ...draft('UAB KAVOS NAMAI'), payee: ' Kavos ', categoryId: 'default:eatingOut' },
        { ...draft('RIMI HYPER'), payee: '  ', resolvedPayee: 'Rimi' },
      ],
      'account-1',
    );
    expect(renamed).toMatchObject({ payee: 'Kavos', categoryId: 'default:eatingOut' });
    expect(cleared).toMatchObject({ payee: 'Rimi', categoryId: null });
  });

  describe('transfers', () => {
    const savings: Transaction = {
      id: 'savings-in',
      accountId: 'savings',
      date: '2026-11-03',
      amount: 320,
      payee: 'From card',
      categoryId: 'default:otherIncome',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const linked = (link: boolean): NamedDraft => ({
      ...draft('To savings'),
      transfer: { transactionId: 'savings-in', accountId: 'savings', link },
    });

    it('links a ticked transfer to the existing side, keeping a snapshot for Undo', () => {
      const changes = importChanges([linked(true)], 'card', [savings]);
      const [imported, other] = changes.save;
      expect(changes.added).toEqual([imported?.id]);
      expect(changes.before).toEqual([savings]);
      expect(imported).toMatchObject({ accountId: 'card', payee: '', categoryId: null });
      expect(other).toEqual({
        ...savings,
        payee: '',
        categoryId: null,
        transferId: imported?.transferId,
      });
    });

    it('imports a plain row when the link is unticked or the other side changed', () => {
      const [plain] = importChanges([linked(false)], 'card', [savings]).save;
      expect(plain).toMatchObject({ payee: 'To savings' });
      expect(plain).not.toHaveProperty('transferId');
      const taken = { ...savings, transferId: 'elsewhere' };
      const changes = importChanges([linked(true)], 'card', [taken]);
      expect(changes.save).toHaveLength(1);
      expect(changes.before).toEqual([]);
      expect(importChanges([linked(true)], 'card', []).save).toHaveLength(1);
    });
  });
});
