import { describe, expect, it } from 'vitest';
import { applyChanges, inverseOf } from './storage.ts';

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

describe('inverseOf', () => {
  const stored = {
    accounts: [record('a', 'A'), record('b', 'B')],
    transactions: [record('t1')],
  };
  const recordsOf = (name: string) => stored[name as keyof typeof stored] ?? [];

  it('removes a record the write added', () => {
    expect(inverseOf({ save: { accounts: [record('new')] } }, recordsOf)).toEqual({
      save: {},
      remove: { accounts: ['new'] },
    });
  });

  it('restores a record the write replaced', () => {
    expect(inverseOf({ save: { accounts: [record('a', 'changed')] } }, recordsOf)).toEqual({
      save: { accounts: [record('a', 'A')] },
      remove: {},
    });
  });

  it('brings back a record the write deleted, and ignores deleting a missing one', () => {
    expect(inverseOf({ remove: { accounts: ['b', 'missing'] } }, recordsOf)).toEqual({
      save: { accounts: [record('b', 'B')] },
      remove: {},
    });
  });

  it('undoes a write across several collections, which applied puts everything back', () => {
    const changes = {
      save: { accounts: [record('a', 'changed'), record('c')], transactions: [record('t2')] },
      remove: { transactions: ['t1'] },
    };
    const inverse = inverseOf(changes, recordsOf);
    expect(inverse).toEqual({
      save: { accounts: [record('a', 'A')], transactions: [record('t1')] },
      remove: { accounts: ['c'], transactions: ['t2'] },
    });
    for (const name of ['accounts', 'transactions'] as const) {
      const after = applyChanges(stored[name], changes, name);
      expect(applyChanges(after, inverse, name)).toEqual(expect.arrayContaining(stored[name]));
      expect(applyChanges(after, inverse, name)).toHaveLength(stored[name].length);
    }
  });
});
