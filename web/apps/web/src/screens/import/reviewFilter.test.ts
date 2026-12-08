import { describe, expect, it } from 'vitest';
import type { NamedDraft } from '@pillowfund/core';
import { filterCounts, filterRows } from './reviewFilter';

const draft = (changes: Partial<NamedDraft> = {}): NamedDraft => ({
  row: { date: '2026-11-02', amount: -320, currency: 'EUR', text: 'Shop', key: 'Shop' },
  importHash: `hash-${Math.random()}`,
  include: true,
  bankText: 'shop',
  payee: 'Shop',
  resolvedPayee: 'Shop',
  categoryId: null,
  categoryChosen: false,
  ...changes,
});

const transfer = { transactionId: 'other', accountId: 'savings', link: true };

const drafts = [
  draft(),
  draft({ categoryId: 'groceries' }),
  draft({ include: false }),
  draft({ transfer }),
  draft({ transfer: { ...transfer, link: false } }),
  draft({ categoryId: 'groceries', include: false }),
];

describe('filterRows', () => {
  it('shows every row for all', () => {
    expect(filterRows(drafts, 'all')).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('shows included rows with no category and no transfer link for needCategory', () => {
    expect(filterRows(drafts, 'needCategory')).toEqual([0, 4]);
  });

  it('shows linked rows for transfers, and unticked rows for skipped', () => {
    expect(filterRows(drafts, 'transfers')).toEqual([3]);
    expect(filterRows(drafts, 'skipped')).toEqual([2, 5]);
  });

  it('shows rows in a category, ticked or not, but not linked ones', () => {
    expect(filterRows(drafts, 'category:groceries')).toEqual([1, 5]);
    expect(
      filterRows([draft({ categoryId: 'groceries', transfer })], 'category:groceries'),
    ).toEqual([]);
  });
});

describe('filterCounts', () => {
  it('counts every filter in one pass and leaves out empty ones', () => {
    expect(Object.fromEntries(filterCounts(drafts))).toEqual({
      all: 6,
      needCategory: 2,
      transfers: 1,
      skipped: 2,
      'category:groceries': 2,
    });
  });
});
