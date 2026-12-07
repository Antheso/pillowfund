import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Account, Transaction } from '../model/types.ts';
import {
  leaveTransfer,
  transferProblems,
  transferRecords,
  transferSides,
  type TransferInput,
} from './transfers.ts';

const account = (id: string, currency: 'EUR' | 'UAH'): Account => ({
  id,
  name: id,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});
const accounts = [account('swed', 'EUR'), account('rev', 'EUR'), account('mono', 'UAH')];

const input = (fields: Partial<TransferInput> = {}): TransferInput => ({
  fromAccountId: 'swed',
  toAccountId: 'rev',
  amount: 5000,
  received: null,
  date: '2026-12-03',
  ...fields,
});

describe('transferProblems', () => {
  it('accepts a transfer between two accounts in one currency', () => {
    expect(transferProblems(input(), accounts)).toEqual({});
  });

  it('needs two different accounts', () => {
    expect(transferProblems(input({ toAccountId: 'swed' }), accounts)).toEqual({
      toAccountId: 'same',
    });
    expect(transferProblems(input({ fromAccountId: '', toAccountId: '' }), accounts)).toEqual({
      fromAccountId: 'required',
      toAccountId: 'required',
    });
  });

  it('needs a positive whole-cent amount', () => {
    expect(transferProblems(input({ amount: 0 }), accounts)).toEqual({ amount: 'required' });
    expect(transferProblems(input({ amount: -5 }), accounts)).toEqual({ amount: 'invalid' });
    expect(transferProblems(input({ amount: 1.5 }), accounts)).toEqual({ amount: 'invalid' });
  });

  it('asks for the amount received only between currencies', () => {
    expect(transferProblems(input({ toAccountId: 'mono' }), accounts)).toEqual({
      received: 'required',
    });
    expect(transferProblems(input({ toAccountId: 'mono', received: 230000 }), accounts)).toEqual(
      {},
    );
    expect(transferProblems(input({ toAccountId: 'mono', received: 0 }), accounts)).toEqual({
      received: 'required',
    });
  });

  it('checks the date and note', () => {
    expect(transferProblems(input({ date: '2026-13-01' }), accounts)).toEqual({ date: 'invalid' });
    expect(transferProblems(input({ note: 'x'.repeat(501) }), accounts)).toEqual({
      note: 'invalid',
    });
  });
});

describe('when transfer sides were added', () => {
  afterEach(() => vi.useRealTimers());
  const plain: Transaction = {
    id: 'p1',
    accountId: 'swed',
    date: '2026-12-03',
    amount: -5000,
    payee: 'Revolut',
    categoryId: null,
    createdAt: '2026-11-01T10:00:00.000Z',
  };

  it('stamps both sides of a new transfer alike', () => {
    vi.useFakeTimers({ now: new Date('2026-12-06T09:00:00.000Z') });
    const { save } = transferRecords(input(), accounts);
    expect(save.map((side) => side.createdAt)).toEqual([
      '2026-12-06T09:00:00.000Z',
      '2026-12-06T09:00:00.000Z',
    ]);
  });

  it('keeps the stamp of a transaction turned into a transfer, for both sides', () => {
    const { save } = transferRecords(input(), accounts, [plain]);
    expect(save.map((side) => side.createdAt)).toEqual([plain.createdAt, plain.createdAt]);
  });

  it("keeps each side's stamp when a transfer is edited or left", () => {
    const { save } = transferRecords(input(), accounts, [plain]);
    const edited = transferRecords(input({ amount: 6000 }), accounts, save);
    expect(edited.save.map((side) => side.createdAt)).toEqual([plain.createdAt, plain.createdAt]);
    const [from] = save;
    if (!from) throw new Error('no side');
    const left = leaveTransfer(
      from,
      save,
      {
        accountId: 'swed',
        date: '2026-12-03',
        amount: -5000,
        payee: 'Cash',
        categoryId: null,
      },
      accounts,
    );
    expect(left.save[0]?.createdAt).toBe(plain.createdAt);
  });
});

describe('transferRecords', () => {
  it('creates two linked sides, money out of one account and into the other', () => {
    const { save, remove } = transferRecords(input({ note: ' rent share ' }), accounts);
    expect(remove).toEqual([]);
    const [from, to] = save;
    expect(from).toMatchObject({
      accountId: 'swed',
      amount: -5000,
      date: '2026-12-03',
      payee: '',
      categoryId: null,
      note: 'rent share',
    });
    expect(to).toMatchObject({ accountId: 'rev', amount: 5000, note: 'rent share' });
    expect(from?.transferId).toBeDefined();
    expect(to?.transferId).toBe(from?.transferId);
    expect(from?.id).not.toBe(to?.id);
  });

  it('uses the amount received between currencies', () => {
    const { save } = transferRecords(input({ toAccountId: 'mono', received: 230000 }), accounts);
    expect(save.map((side) => [side.accountId, side.amount])).toEqual([
      ['swed', -5000],
      ['mono', 230000],
    ]);
  });

  it('ignores a stale amount received when the currencies match', () => {
    const { save } = transferRecords(input({ received: 230000 }), accounts);
    expect(save[1]?.amount).toBe(5000);
  });

  it('edits a transfer in place, keeping IDs, the link and import hashes', () => {
    const [from, to] = transferRecords(input(), accounts).save as [Transaction, Transaction];
    const imported = { ...to, importHash: 'h1', importId: 'i1' };
    const { save, remove } = transferRecords(
      input({ toAccountId: 'mono', amount: 7000, received: 320000 }),
      accounts,
      [from, imported],
    );
    expect(remove).toEqual([]);
    expect(save).toEqual([
      { ...from, amount: -7000 },
      {
        ...imported,
        accountId: 'mono',
        amount: 320000,
      },
    ]);
  });

  it('turns an expense into a transfer, keeping its ID', () => {
    const expense: Transaction = {
      id: 'e1',
      accountId: 'swed',
      date: '2026-12-03',
      amount: -5000,
      payee: 'To savings',
      categoryId: 'food',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const { save, remove } = transferRecords(input(), accounts, [expense]);
    expect(remove).toEqual([]);
    expect(save[0]).toMatchObject({ id: 'e1', payee: '', categoryId: null, amount: -5000 });
    expect(save[1]?.id).not.toBe('e1');
    expect(save[1]?.transferId).toBe(save[0]?.transferId);
  });

  it('refuses invalid input', () => {
    expect(() => transferRecords(input({ toAccountId: 'swed' }), accounts)).toThrow();
  });
});

describe('transferSides and leaveTransfer', () => {
  const [from, to] = transferRecords(input(), accounts).save as [Transaction, Transaction];
  const other: Transaction = {
    id: 'x',
    accountId: 'swed',
    date: '2026-12-03',
    amount: -100,
    payee: 'Rimi',
    categoryId: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('finds both sides from either one', () => {
    expect(transferSides(to, [other, to, from])).toEqual({ from, to });
    expect(transferSides(from, [from])).toEqual({ from, to: undefined });
  });

  it('turns a transfer back into a plain transaction and removes the other side', () => {
    const { save, remove } = leaveTransfer(
      { ...to, importId: 'i1' },
      [from, to],
      { accountId: 'rev', date: '2026-12-03', amount: 5000, payee: 'Refund', categoryId: null },
      accounts,
    );
    expect(remove).toEqual([from.id]);
    expect(save).toEqual([
      {
        id: to.id,
        createdAt: to.createdAt,
        accountId: 'rev',
        date: '2026-12-03',
        amount: 5000,
        payee: 'Refund',
        categoryId: null,
        importId: 'i1',
      },
    ]);
  });
});
