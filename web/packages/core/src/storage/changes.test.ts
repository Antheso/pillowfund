import { describe, expect, it } from 'vitest';
import { applyChanges } from './storage.ts';

const record = (id: string, name = id) => ({ id, name });

describe('applyChanges', () => {
  it('replaces saved records in place and adds new ones at the end', () => {
    const records = [record('a'), record('b')];
    expect(
      applyChanges(records, { save: { accounts: [record('c'), record('a', 'A')] } }, 'accounts'),
    ).toEqual([record('a', 'A'), record('b'), record('c')]);
  });

  it('removes deleted records, ignoring missing ids', () => {
    const records = [record('a'), record('b')];
    expect(applyChanges(records, { remove: { accounts: ['a', 'zz'] } }, 'accounts')).toEqual([
      record('b'),
    ]);
  });

  it('keeps the last copy when one write saves an id twice', () => {
    expect(
      applyChanges(
        [],
        { save: { accounts: [record('a', 'first'), record('a', 'last')] } },
        'accounts',
      ),
    ).toEqual([record('a', 'last')]);
  });

  it('deletes after saving, as storage does, so a record saved and deleted in one write is gone', () => {
    expect(
      applyChanges(
        [record('a')],
        { save: { accounts: [record('a', 'A'), record('b')] }, remove: { accounts: ['a', 'b'] } },
        'accounts',
      ),
    ).toEqual([]);
  });

  it('leaves records alone when the write is for another collection', () => {
    const records = [record('a')];
    expect(applyChanges(records, { remove: { transactions: ['a'] } }, 'accounts')).toEqual(records);
  });
});
