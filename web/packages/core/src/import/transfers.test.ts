import { describe, expect, it } from 'vitest';
import type { Account, Transaction } from '../model/types.ts';
import type { NamedDraft } from './names.ts';
import { linkSides, linkTransfer, matchTransfers } from './transfers.ts';

const account = (id: string, currency: Account['currency'], archived = false): Account => ({
  id,
  name: id,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived,
});
const accounts = [
  account('card', 'EUR'),
  account('savings', 'EUR'),
  account('hryvnia', 'UAH'),
  account('old', 'EUR', true),
];

const existing = (
  id: string,
  accountId: string,
  amount: number,
  date: string,
  fields: Partial<Transaction> = {},
): Transaction => ({
  id,
  accountId,
  date,
  amount,
  payee: id,
  categoryId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...fields,
});

const draft = (
  amount: number,
  date = '2026-11-02',
  fields: Partial<NamedDraft> = {},
): NamedDraft => ({
  row: { date, amount, currency: 'EUR', text: 'Transfer', key: `${amount}${date}` },
  importHash: `hash-${amount}-${date}`,
  include: true,
  bankText: 'transfer',
  payee: 'Transfer',
  resolvedPayee: 'Transfer',
  categoryId: null,
  categoryChosen: false,
  ...fields,
});
const transferDraft = (amount: number, date = '2026-11-02') =>
  draft(amount, date, {
    row: { date, amount, currency: 'EUR', text: 'Top up', key: 'k', hints: { transfer: true } },
  });

const match = (drafts: NamedDraft[], transactions: Transaction[]) =>
  matchTransfers(drafts, { accountId: 'card', accounts, transactions }).map(
    (named) => named.transfer,
  );

describe('matchTransfers', () => {
  it('links the opposite amount within three days in an account of the same currency', () => {
    expect(match([draft(-5000)], [existing('in', 'savings', 5000, '2026-11-03')])).toEqual([
      { transactionId: 'in', accountId: 'savings', link: true },
    ]);
    expect(match([draft(-5000)], [existing('in', 'savings', 5000, '2026-11-06')])).toEqual([
      undefined,
    ]);
    expect(match([draft(-5000)], [existing('in', 'savings', 4999, '2026-11-02')])).toEqual([
      undefined,
    ]);
  });

  it('takes the closest date, and leaves a tie alone', () => {
    const near = existing('near', 'savings', 5000, '2026-11-02');
    const far = existing('far', 'savings', 5000, '2026-11-04');
    expect(match([draft(-5000)], [far, near])[0]?.transactionId).toBe('near');
    const before = existing('before', 'savings', 5000, '2026-11-01');
    const after = existing('after', 'savings', 5000, '2026-11-03');
    expect(match([draft(-5000)], [before, after])).toEqual([undefined]);
  });

  it('skips transfers, the same account, archived accounts and rows with a reason', () => {
    expect(
      match(
        [draft(-5000), draft(-5000, '2026-11-02', { reason: 'duplicate', include: false })],
        [
          existing('linked', 'savings', 5000, '2026-11-02', { transferId: 't' }),
          existing('own', 'card', 5000, '2026-11-02'),
          existing('archived', 'old', 5000, '2026-11-02'),
        ],
      ),
    ).toEqual([undefined, undefined]);
    expect(
      match(
        [draft(-5000, '2026-11-02', { reason: 'duplicate', include: false })],
        [existing('in', 'savings', 5000, '2026-11-02')],
      ),
    ).toEqual([undefined]);
  });

  it('links each existing transaction once', () => {
    expect(
      match(
        [draft(-5000, '2026-11-02'), draft(-5000, '2026-11-03')],
        [existing('in', 'savings', 5000, '2026-11-02')],
      ),
    ).toEqual([{ transactionId: 'in', accountId: 'savings', link: true }, undefined]);
  });

  it('suggests a transfer across currencies when the bank says so and one fits', () => {
    const hryvnias = existing('uah', 'hryvnia', 230000, '2026-11-02');
    expect(match([transferDraft(-5000)], [hryvnias])).toEqual([
      { transactionId: 'uah', accountId: 'hryvnia', link: false },
    ]);
    expect(match([draft(-5000)], [hryvnias])).toEqual([undefined]);
    expect(
      match([transferDraft(-5000)], [hryvnias, existing('uah2', 'hryvnia', 10000, '2026-11-02')]),
    ).toEqual([undefined]);
  });

  it('matches a big file quickly', () => {
    const drafts = Array.from({ length: 20_000 }, (_, index) => draft(-(index % 3000) - 1));
    const transactions = Array.from({ length: 20_000 }, (_, index) =>
      existing(`t${index}`, 'savings', (index % 5000) + 1, `2026-11-0${1 + (index % 9)}`),
    );
    const started = Date.now();
    matchTransfers(drafts, { accountId: 'card', accounts, transactions });
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('linkTransfer', () => {
  it('ticks or unticks one row', () => {
    const rows = [
      draft(-5000, '2026-11-02', {
        transfer: { transactionId: 'a', accountId: 'savings', link: true },
      }),
      draft(-100, '2026-11-02', {
        transfer: { transactionId: 'b', accountId: 'savings', link: true },
      }),
    ];
    expect(linkTransfer(rows, 0, false).map((row) => row.transfer?.link)).toEqual([false, true]);
  });
});

describe('linkSides', () => {
  it('links two transactions as a transfer, each keeping its own date and identity', () => {
    const imported = existing('new', 'card', -5000, '2026-11-02', {
      payee: 'To savings',
      categoryId: 'default:shopping',
      importHash: 'h',
      importId: 'i',
    });
    const other = existing('old', 'savings', 5000, '2026-11-03', {
      note: 'Rainy day',
      categoryId: 'default:otherIncome',
    });
    const [from, to] = linkSides(imported, other);
    expect(from.transferId).toBeDefined();
    expect(to.transferId).toBe(from.transferId);
    expect(from).toEqual({
      ...imported,
      payee: '',
      categoryId: null,
      transferId: from.transferId,
    });
    expect(to).toEqual({ ...other, payee: '', categoryId: null, transferId: from.transferId });
  });
});
