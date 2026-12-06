import { MemoryStorage, type Transaction } from '@pillowfund/core';
import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DataProvider } from './DataProvider';
import { preloadCollections, useRecordWriter, type RecordWriter } from './queries';
import { createQueryClient } from './queryClient';

const transaction: Transaction = {
  id: 't1',
  accountId: 'a1',
  date: '2026-12-05',
  amount: -320,
  payee: 'Coffee Corner',
  categoryId: null,
};

describe('useRecordWriter', () => {
  it('keeps saving and deleting after its component unmounts', async () => {
    const storage = new MemoryStorage();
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
    unmount();
    const cached = () => queryClient.getQueryData<Transaction[]>(['collection', 'transactions']);

    await act(() => writer?.save('transactions', [transaction]));
    expect(await storage.collection('transactions').get('t1')).toEqual(transaction);
    await waitFor(() => expect(cached()).toEqual([transaction]));

    await act(() => writer?.remove('transactions', ['t1']));
    expect(await storage.collection('transactions').getAll()).toEqual([]);
    await waitFor(() => expect(cached()).toEqual([]));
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
