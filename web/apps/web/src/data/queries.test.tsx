import {
  MemoryStorage,
  type Account,
  type CategoryGuesser,
  type CollectionName,
  type Transaction,
} from '@pillowfund/core';
import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DataProvider } from './DataProvider';
import {
  preloadCollections,
  useCategoryGuesser,
  useRecordWriter,
  type RecordWriter,
} from './queries';
import { createQueryClient } from './queryClient';

const transaction: Transaction = {
  id: 't1',
  accountId: 'a1',
  date: '2026-12-05',
  amount: -320,
  payee: 'Coffee Corner',
  categoryId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const account: Account = {
  id: 'a1',
  name: 'Swedbank card',
  type: 'checking',
  currency: 'EUR',
  openingBalance: 0,
  openingDate: '2026-12-01',
  archived: false,
};

/** Memory storage that counts reads, to tell whether the cache was refreshed from storage. */
class CountingStorage extends MemoryStorage {
  reads = 0;
  override collection<K extends CollectionName>(name: K) {
    const inner = super.collection(name);
    return {
      get: (id: string) => {
        this.reads++;
        return inner.get(id);
      },
      getAll: () => {
        this.reads++;
        return inner.getAll();
      },
    };
  }
}

async function setUp() {
  const storage = new CountingStorage();
  const queryClient = createQueryClient();
  await preloadCollections(queryClient, storage);
  let writer: RecordWriter | undefined;
  function Grab() {
    writer = useRecordWriter();
    return null;
  }
  const { unmount } = render(
    <DataProvider storage={storage} queryClient={queryClient}>
      <Grab />
    </DataProvider>,
  );
  const cached = <T,>(name: string) => queryClient.getQueryData<T[]>(['collection', name]);
  return { storage, getWriter: () => writer, unmount, cached };
}

describe('useRecordWriter', () => {
  it('keeps saving and deleting after its component unmounts', async () => {
    const { storage, getWriter, unmount, cached } = await setUp();
    const writer = getWriter();
    unmount();

    await act(() => writer?.write({ save: { transactions: [transaction] } }));
    expect(await storage.collection('transactions').get('t1')).toEqual(transaction);
    await waitFor(() => expect(cached('transactions')).toEqual([transaction]));

    await act(() => writer?.write({ remove: { transactions: ['t1'] } }));
    expect(await storage.collection('transactions').getAll()).toEqual([]);
    await waitFor(() => expect(cached('transactions')).toEqual([]));
  });

  it('writes changes across collections and refreshes each one', async () => {
    const { storage, getWriter, cached } = await setUp();
    await act(() => getWriter()?.write({ save: { transactions: [transaction] } }));

    const moved = { ...transaction, id: 't2' };
    await act(() =>
      getWriter()?.write({
        save: { accounts: [account], transactions: [moved] },
        remove: { transactions: ['t1'] },
      }),
    );

    expect(await storage.collection('transactions').getAll()).toEqual([moved]);
    await waitFor(() => expect(cached('transactions')).toEqual([moved]));
    await waitFor(() => expect(cached('accounts')).toEqual([account]));
  });
});

describe('useRecordWriter and the cache', () => {
  it('updates the cache with what was written, without reading storage again', async () => {
    const { storage, getWriter, cached } = await setUp();
    const moved = { ...transaction, id: 't2' };
    const readsBefore = storage.reads;

    await act(() => getWriter()?.write({ save: { transactions: [transaction, moved] } }));
    expect(cached('transactions')).toEqual([transaction, moved]);
    await act(() =>
      getWriter()?.write({ save: { transactions: [{ ...transaction, amount: -400 }] } }),
    );
    expect(cached('transactions')).toEqual([{ ...transaction, amount: -400 }, moved]);
    await act(() =>
      getWriter()?.write({ save: { accounts: [account] }, remove: { transactions: ['t2'] } }),
    );
    expect(storage.reads).toBe(readsBefore);

    expect(cached('transactions')).toEqual(await storage.collection('transactions').getAll());
    expect(cached('transactions')).toEqual([{ ...transaction, amount: -400 }]);
    expect(cached('accounts')).toEqual(await storage.collection('accounts').getAll());
  });

  it('caches its own copy, so changing a saved object later changes nothing', async () => {
    const { getWriter, cached } = await setUp();
    const draft = { ...transaction };
    await act(() => getWriter()?.write({ save: { transactions: [draft] } }));
    draft.payee = 'Changed';
    expect(cached('transactions')).toEqual([transaction]);
  });

  it('returns the write that undoes it', async () => {
    const { storage, getWriter, cached } = await setUp();
    await act(() => getWriter()?.write({ save: { transactions: [transaction] } }));
    const moved = { ...transaction, id: 't2' };

    const undo = await act(() =>
      getWriter()?.write({
        save: { accounts: [account], transactions: [moved] },
        remove: { transactions: ['t1'] },
      }),
    );
    await act(() => (undo ? getWriter()?.write(undo) : undefined));

    expect(await storage.collection('transactions').getAll()).toEqual([transaction]);
    expect(await storage.collection('accounts').getAll()).toEqual([]);
    expect(cached('transactions')).toEqual([transaction]);
  });

  it('leaves the cache as it was when a write fails, and rejects for the caller', async () => {
    const { getWriter, cached } = await setUp();
    await act(() => getWriter()?.write({ save: { transactions: [transaction] } }));
    const broken = { ...transaction, id: undefined } as unknown as Transaction;

    await expect(
      getWriter()?.write({
        save: { accounts: [account], transactions: [broken] },
        remove: { transactions: ['t1'] },
      }),
    ).rejects.toThrow();
    expect(cached('transactions')).toEqual([transaction]);
    expect(cached('accounts')).toEqual([]);
  });
});

describe('preloadCollections', () => {
  it('keeps collections no screen shows in the cache for good', async () => {
    vi.useFakeTimers();
    try {
      const storage = new MemoryStorage();
      const queryClient = createQueryClient();
      await preloadCollections(queryClient, storage);
      const wellPastTheDefaultFiveMinutes = 60 * 60 * 1000;
      await vi.advanceTimersByTimeAsync(wellPastTheDefaultFiveMinutes);
      expect(queryClient.getQueryData(['collection', 'budgets'])).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('useCategoryGuesser', () => {
  it('builds once per change to the data, not on every render', async () => {
    const storage = new MemoryStorage();
    const queryClient = createQueryClient();
    await preloadCollections(queryClient, storage);
    const built: CategoryGuesser[] = [];
    let writer: RecordWriter | undefined;
    function Grab() {
      built.push(useCategoryGuesser());
      writer = useRecordWriter();
      return null;
    }
    const app = () => (
      <DataProvider storage={storage} queryClient={queryClient}>
        <Grab />
      </DataProvider>
    );
    const { rerender } = render(app());
    rerender(app());
    rerender(app());
    expect(built.length).toBeGreaterThanOrEqual(3);
    expect(new Set(built).size).toBe(1);

    await act(() => writer?.write({ save: { transactions: [transaction] } }));
    await waitFor(() => expect(new Set(built).size).toBe(2));
  });
});
