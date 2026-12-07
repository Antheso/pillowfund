import type { Mapping, NamedDraft } from '@pillowfund/core';
import { describe, expect, it } from 'vitest';
import {
  backFromMap,
  backFromReview,
  hasWork,
  startOver,
  type FileRead,
  type WizardState,
} from './wizardState';

const file = { name: 'statement.csv', header: ['A'], cells: [['1']] };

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

const read: FileRead = {
  kind: 'read',
  header: file.header,
  cells: file.cells,
  formatId: 'revolut',
  rows: [],
  skipped: 0,
  invalidRows: [],
  balances: [],
  pending: [],
};

const review = (fields: Partial<Extract<WizardState, { step: 'review' }>> = {}) =>
  ({
    step: 'review',
    accountId: 'a',
    file,
    read,
    group: 'Savings',
    mapping: null,
    drafts: [{ include: true } as NamedDraft],
    startingPoint: null,
    useStartingPoint: true,
    ...fields,
  }) satisfies WizardState;

describe('hasWork', () => {
  it('is true once a file is loaded', () => {
    const empty: WizardState = { step: 'upload', accountId: 'a', file: null, problem: null };
    expect(hasWork(empty)).toBe(false);
    expect(hasWork({ step: 'map', accountId: 'a', file, mapping })).toBe(true);
  });
});

describe('step changes', () => {
  it('start over at Upload after a failure, keeping only the account', () => {
    expect(startOver(review())).toEqual({
      step: 'upload',
      accountId: 'a',
      file: null,
      problem: 'failed',
    });
  });

  it('go back from Map to Upload with the file and the mapping so far', () => {
    expect(backFromMap({ step: 'map', accountId: 'a', file, mapping })).toEqual({
      step: 'upload',
      accountId: 'a',
      file,
      read: null,
      group: null,
      mapping,
    });
  });

  it('go back from Review to Map for a mapped file', () => {
    expect(backFromReview(review({ mapping }))).toEqual({
      step: 'map',
      accountId: 'a',
      file,
      mapping,
    });
  });

  it('go back from Review to Upload for a recognized file, keeping what was read', () => {
    expect(backFromReview(review())).toEqual({
      step: 'upload',
      accountId: 'a',
      file,
      read,
      group: 'Savings',
      mapping: null,
    });
  });
});
