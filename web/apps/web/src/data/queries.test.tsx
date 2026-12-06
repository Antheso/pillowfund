import { MemoryStorage, type Account, type Transaction } from '@pillowfund/core';
import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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

const account: Account = {
  id: 'a1',
  name: 'Swedbank card',
  type: 'checking',
  currency: 'EUR',
  openingBalance: 0,
  openingDate: '2026-12-01',
  archived: false,
};

async function setUp() {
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
  const cached = <T,>(name: string) => queryClient.getQueryData<T[]>(['collection', name]);
  return { storage, writer: () => writer, unmount, cached };
}

describe('useRecordWriter', () => {
  it('keeps saving and deleting after its component unmounts', async () => {
    const { storage, writer: grab, unmount, cached: cachedIn } = await setUp();
    const writer = grab();
    unmount();
    const cached = () => cachedIn<Transaction>('transactions');

    await act(() => writer?.save('transactions', [transaction]));
    expect(await storage.collection('transactions').get('t1')).toEqual(transaction);
    await waitFor(() => expect(cached()).toEqual([transaction]));

    await act(() => writer?.remove('transactions', ['t1']));
    expect(await storage.collection('transactions').getAll()).toEqual([]);
    await waitFor(() => expect(cached()).toEqual([]));
  });

  it('writes changes across collections and refreshes each one', async () => {
    const { storage, writer, cached } = await setUp();
    await act(() => writer()?.save('transactions', [transaction]));

    const moved = { ...transaction, id: 't2' };
    await act(() =>
      writer()?.write({
        save: { accounts: [account], transactions: [moved] },
        remove: { transactions: ['t1'] },
      }),
    );

    expect(await storage.collection('transactions').getAll()).toEqual([moved]);
    await waitFor(() => expect(cached('transactions')).toEqual([moved]));
    await waitFor(() => expect(cached('accounts')).toEqual([account]));
  });
});
