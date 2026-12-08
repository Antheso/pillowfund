import { describe, expect, it } from 'vitest';
import { accountBalance, accountDeletion } from '../accounts/accounts.ts';
import type { Account, Transaction } from '../model/types.ts';
import type { TransferInput } from './transfers.ts';
import type { StorageChanges } from '../storage/storage.ts';
import {
  editedRecords,
  editorChanges,
  editorStart,
  switchDirection,
  type EditDirection,
  type EditorContext,
  type NewTransactionDefaults,
} from './editing.ts';

const account = (id: string, name: string, currency: 'EUR' | 'UAH' = 'EUR'): Account => ({
  id,
  name,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});
const accounts = [
  account('cur', 'Current'),
  account('sav', 'Savings'),
  account('mono', 'Mono', 'UAH'),
];

const record = (
  fields: Partial<Transaction> & Pick<Transaction, 'id' | 'amount'>,
): Transaction => ({
  accountId: 'cur',
  date: '2026-12-03',
  payee: 'Shop',
  categoryId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...fields,
});

// Current −€50 on Nov 30 and Savings +€50 on Dec 1, linked on import.
const out = record({
  id: 'out',
  amount: -5000,
  date: '2026-11-30',
  payee: '',
  transferId: 'x',
  importHash: 'h-out',
});
const into = record({
  id: 'in',
  accountId: 'sav',
  amount: 5000,
  date: '2026-12-01',
  payee: '',
  transferId: 'x',
  importHash: 'h-in',
});
const coffee = record({
  id: 'coffee',
  amount: -320,
  payee: 'Coffee',
  categoryId: 'eat',
  note: 'oat',
});
const refund = record({
  id: 'refund',
  accountId: 'sav',
  amount: 2000,
  payee: 'Shop',
  importHash: 'h-r',
});
const transactions = [out, into, coffee, refund];

const context: EditorContext = { transactions, accounts };

const balancesAfter = (changes: StorageChanges) => {
  const saved = changes.save?.transactions ?? [];
  const gone = new Set([...(changes.remove?.transactions ?? []), ...saved.map((t) => t.id)]);
  const after = [...transactions.filter((t) => !gone.has(t.id)), ...saved];
  return accounts.map((account) => accountBalance(account, after));
};
const balancesBefore = accounts.map((account) => accountBalance(account, transactions));
const defaults: NewTransactionDefaults = { accountId: () => 'cur', date: '2026-12-06' };

describe('editedRecords', () => {
  it('is both sides of a transfer, the transaction itself, or nothing for a new one', () => {
    expect(editedRecords(into, transactions)).toEqual([out, into]);
    expect(editedRecords(coffee, transactions)).toEqual([coffee]);
    expect(editedRecords(null, transactions)).toEqual([]);
  });
});

describe('editorStart', () => {
  it('starts a new transaction as money out, in the default account, on the default date', () => {
    expect(editorStart(null, context, defaults)).toEqual({
      direction: 'out',
      amount: null,
      payee: '',
      categoryId: undefined,
      accountId: 'cur',
      toAccountId: 'sav',
      received: null,
      date: '2026-12-06',
      note: '',
    });
  });

  it('opens a transaction with its own fields', () => {
    expect(editorStart(coffee, context, defaults)).toEqual({
      direction: 'out',
      amount: 320,
      payee: 'Coffee',
      categoryId: 'eat',
      accountId: 'cur',
      toAccountId: 'sav',
      received: null,
      date: '2026-12-03',
      note: 'oat',
    });
    expect(editorStart(refund, context, defaults)).toMatchObject({
      direction: 'in',
      amount: 2000,
      accountId: 'sav',
      toAccountId: 'cur',
    });
  });

  it('opens either side of a transfer from the sending side', () => {
    const expected = {
      direction: 'transfer',
      amount: 5000,
      payee: '',
      accountId: 'cur',
      toAccountId: 'sav',
      received: null,
    };
    expect(editorStart(out, context, defaults)).toMatchObject({ ...expected, date: '2026-11-30' });
    expect(editorStart(into, context, defaults)).toMatchObject({ ...expected, date: '2026-12-01' });
  });

  it('fills in Received only when the two sides are in different currencies', () => {
    const euros = record({ id: 'eur', amount: -5000, transferId: 'z' });
    const hryvnias = record({ id: 'uah', accountId: 'mono', amount: 230000, transferId: 'z' });
    const across = { transactions: [euros, hryvnias], accounts };
    expect(editorStart(euros, across, defaults).received).toBe(230000);
  });
});

describe('switchDirection', () => {
  const fieldsOf = (original: Transaction | null) => editorStart(original, context, defaults);
  const walk = (original: Transaction | null, ...steps: EditDirection[]) => {
    let fields = fieldsOf(original);
    for (const next of steps) {
      fields = {
        ...fields,
        ...switchDirection(original, fields.direction, next, fields, accounts),
      };
      fields.direction = next;
    }
    return fields;
  };
  const switched = (original: Transaction | null, ...steps: EditDirection[]) => {
    const { accountId, toAccountId } = walk(original, ...steps);
    return { accountId, toAccountId };
  };
  const amounts = (original: Transaction, ...steps: EditDirection[]) => {
    const { amount, received } = walk(original, ...steps);
    return [amount, received];
  };

  it('keeps either side of a transfer in its own account when it becomes plain', () => {
    expect(switched(into, 'in')).toEqual({ accountId: 'sav', toAccountId: 'cur' });
    expect(switched(into, 'out')).toEqual({ accountId: 'sav', toAccountId: 'cur' });
    expect(switched(out, 'in')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
    expect(switched(out, 'out')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
  });

  it('puts saved money in into To and money out into From when it becomes a transfer', () => {
    expect(switched(refund, 'transfer')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
    expect(switched(coffee, 'transfer')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
  });

  it("keeps a new transaction's account in From, as nothing has been saved to move", () => {
    expect(switched(null, 'in', 'transfer')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
    expect(switched(null, 'transfer', 'in')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
  });

  it('comes back to where it started', () => {
    expect(switched(into, 'in', 'transfer')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
    expect(switched(refund, 'transfer', 'in')).toEqual({ accountId: 'sav', toAccountId: 'cur' });
  });

  it('leaves the accounts alone between money in and money out', () => {
    expect(switched(refund, 'out')).toEqual({ accountId: 'sav', toAccountId: 'cur' });
  });

  it('picks another account for To when both would be the same', () => {
    const fields = { accountId: 'sav', toAccountId: 'sav', amount: '', received: '' };
    expect(switchDirection(null, 'out', 'transfer', fields, accounts)).toMatchObject({
      accountId: 'sav',
      toAccountId: 'cur',
    });
  });

  it('gives the receiving side its own amount when the currencies differ', () => {
    const hryvnias = record({ id: 'uah', accountId: 'mono', amount: 230000, transferId: 'z' });
    const euros = record({ id: 'eur', amount: -5000, transferId: 'z' });
    const withUah: EditorContext = { transactions: [euros, hryvnias], accounts };
    const start = editorStart(hryvnias, withUah, defaults);
    expect([start.amount, start.received]).toEqual([5000, 230000]);
    const plain = switchDirection(hryvnias, 'transfer', 'in', start, accounts);
    expect(plain).toMatchObject({ accountId: 'mono', amount: 230000 });
    expect(switchDirection(hryvnias, 'in', 'transfer', plain, accounts)).toMatchObject({
      accountId: 'cur',
      toAccountId: 'mono',
      amount: 5000,
      received: 230000,
    });
  });

  it('goes by the saved sign, not the direction picked, so money in stays in To', () => {
    expect(switched(refund, 'out', 'transfer')).toEqual({ accountId: 'cur', toAccountId: 'sav' });
  });

  it('offers an account in the same currency for the other side first', () => {
    const hryvnias = record({ id: 'uah', accountId: 'mono', amount: 230000 });
    const withTwoUah = [...accounts, account('privat', 'Privat', 'UAH')];
    const fields = editorStart(
      hryvnias,
      { transactions: [hryvnias], accounts: withTwoUah },
      defaults,
    );
    expect(switchDirection(hryvnias, 'in', 'transfer', fields, withTwoUah)).toMatchObject({
      accountId: 'privat',
      toAccountId: 'mono',
      amount: 230000,
    });
  });

  it('keeps the amount between accounts in the same currency', () => {
    expect(amounts(into, 'in')).toEqual([5000, null]);
    expect(amounts(refund, 'transfer')).toEqual([2000, null]);
  });

  it('moves money in to Received when it becomes a transfer from another currency', () => {
    const hryvnias = record({ id: 'uah', accountId: 'mono', amount: 230000 });
    const fields = editorStart(hryvnias, { transactions: [hryvnias], accounts }, defaults);
    expect(switchDirection(hryvnias, 'in', 'transfer', fields, accounts)).toMatchObject({
      accountId: 'cur',
      toAccountId: 'mono',
      amount: null,
      received: 230000,
    });
  });
});

describe('editorChanges', () => {
  const plain = {
    accountId: 'cur',
    date: '2026-12-03',
    amount: -450,
    payee: 'Tea',
    categoryId: null,
  };

  it('adds a new transaction', () => {
    const changes = editorChanges(null, context, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: expect.any(String) }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('edits a transaction in place', () => {
    const changes = editorChanges(coffee, context, {
      kind: 'transaction',
      input: plain,
    });
    expect(changes.save?.transactions).toMatchObject([{ ...plain, id: 'coffee' }]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('turns a transaction into a transfer, keeping it as the side its sign matches', () => {
    const changes = editorChanges(coffee, context, {
      kind: 'transfer',
      input: {
        fromAccountId: 'cur',
        toAccountId: 'sav',
        amount: 320,
        received: null,
        date: '2026-12-03',
      },
    });
    const [from, to] = changes.save?.transactions ?? [];
    expect(from).toMatchObject({ id: 'coffee', accountId: 'cur', amount: -320 });
    expect(to).toMatchObject({ accountId: 'sav', amount: 320, transferId: from?.transferId });
  });

  const transferInput = (fields: Partial<TransferInput> = {}): TransferInput => ({
    fromAccountId: 'cur',
    toAccountId: 'sav',
    amount: 5000,
    received: null,
    date: '2026-12-01',
    ...fields,
  });
  const sidesAfter = (original: Transaction, input: TransferInput, all = transactions) =>
    editorChanges(original, { transactions: all, accounts }, { kind: 'transfer', input }).save
      ?.transactions;

  it('keeps each side on its own date when the date is left alone', () => {
    expect(sidesAfter(into, transferInput({ amount: 6000 }))).toMatchObject([
      { id: 'out', date: '2026-11-30', amount: -6000, importHash: 'h-out' },
      { id: 'in', date: '2026-12-01', amount: 6000, importHash: 'h-in' },
    ]);
  });

  it('moves both sides to a date the editor changed', () => {
    expect(sidesAfter(into, transferInput({ date: '2026-12-02' }))).toMatchObject([
      { id: 'out', date: '2026-12-02' },
      { id: 'in', date: '2026-12-02' },
    ]);
    expect(sidesAfter(into, transferInput({ date: '2026-11-30' }))).toMatchObject([
      { id: 'out', date: '2026-11-30' },
      { id: 'in', date: '2026-11-30' },
    ]);
  });

  it('removes nothing when a transfer is edited', () => {
    const changes = editorChanges(into, context, { kind: 'transfer', input: transferInput() });
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('gives a side moved to another account the date in the form', () => {
    const swapped = transferInput({ fromAccountId: 'sav', toAccountId: 'cur' });
    expect(sidesAfter(into, swapped)).toMatchObject([
      { id: 'out', accountId: 'sav', date: '2026-12-01' },
      { id: 'in', accountId: 'cur', date: '2026-12-01' },
    ]);
  });

  it("keeps the other side's note when the opened side has none and the note is left blank", () => {
    const noted = [out, { ...into, note: 'from current' }];
    const notes = sidesAfter(out, transferInput({ date: '2026-11-30' }), noted)?.map(
      (side) => side.note,
    );
    expect(notes).toEqual([undefined, 'from current']);
  });

  it('gives both sides a note the editor changed, and keeps their own notes otherwise', () => {
    const noted = [
      { ...out, note: 'to savings' },
      { ...into, note: 'from current' },
    ];
    const [sending] = noted;
    if (!sending) throw new Error('no side');
    const input = transferInput({ date: '2026-11-30' });
    const notes = (note: string) =>
      sidesAfter(sending, { ...input, note }, noted)?.map((side) => side.note);
    expect(notes('to savings')).toEqual(['to savings', 'from current']);
    expect(notes(' to savings ')).toEqual(['to savings', 'from current']);
    expect(notes('rent')).toEqual(['rent', 'rent']);
    expect(notes('')).toEqual([undefined, undefined]);
  });

  it('gives the new side of a converted transaction the date and note in the form', () => {
    const input = transferInput({ amount: 320, date: '2026-12-03', note: 'oat' });
    expect(sidesAfter(coffee, input)).toMatchObject([
      { id: 'coffee', date: '2026-12-03', note: 'oat' },
      { date: '2026-12-03', note: 'oat' },
    ]);
  });

  it('turns a transfer back into a plain transaction, keeping an imported other side as plain', () => {
    const changes = editorChanges(into, context, {
      kind: 'transaction',
      input: { ...plain, accountId: 'sav', amount: 5000, payee: 'Gift' },
    });
    const [kept, other] = changes.save?.transactions ?? [];
    expect(kept).toMatchObject({ id: 'in', accountId: 'sav', amount: 5000, payee: 'Gift' });
    expect(kept).not.toHaveProperty('transferId');
    expect(other).toEqual({
      id: 'out',
      accountId: 'cur',
      date: '2026-11-30',
      amount: -5000,
      payee: 'Savings',
      categoryId: null,
      importHash: 'h-out',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('turns money in into a transfer that keeps it in its account, sign and import hash', () => {
    const start = editorStart(refund, context, defaults);
    const fields = switchDirection(refund, start.direction, 'transfer', start, accounts);
    const changes = editorChanges(refund, context, {
      kind: 'transfer',
      input: {
        fromAccountId: fields.accountId,
        toAccountId: fields.toAccountId,
        amount: 2000,
        received: null,
        date: '2026-12-03',
      },
    });
    const [from, to] = changes.save?.transactions ?? [];
    expect(from).toMatchObject({ accountId: 'cur', amount: -2000 });
    expect(from).not.toHaveProperty('importHash');
    expect(to).toMatchObject({ id: 'refund', accountId: 'sav', amount: 2000, importHash: 'h-r' });
    const [current, savings, mono] = balancesBefore;
    expect(balancesAfter(changes)).toEqual([(current ?? 0) - 2000, savings, mono]);
  });

  it('leaves both balances alone when either side of an imported transfer becomes plain', () => {
    for (const side of [out, into]) {
      const start = editorStart(side, context, defaults);
      const next = side.amount > 0 ? 'in' : 'out';
      const fields = switchDirection(side, start.direction, next, start, accounts);
      const changes = editorChanges(side, context, {
        kind: 'transaction',
        input: {
          accountId: fields.accountId,
          date: side.date,
          amount: side.amount,
          payee: 'Moved',
          categoryId: null,
        },
      });
      expect(balancesAfter(changes)).toEqual(balancesBefore);
    }
  });

  it('turns a transfer back into a plain transaction from the sending side too', () => {
    const changes = editorChanges(out, context, { kind: 'transaction', input: plain });
    expect(changes.save?.transactions).toMatchObject([
      { id: 'out', accountId: 'cur' },
      { id: 'in', accountId: 'sav', amount: 5000, payee: 'Current', importHash: 'h-in' },
    ]);
    expect(changes.remove?.transactions).toEqual([]);
  });

  it('names an imported other side after the account the record is saved to', () => {
    const changes = editorChanges(into, context, {
      kind: 'transaction',
      input: { ...plain, accountId: 'mono', amount: 5000 },
    });
    expect(changes.save?.transactions?.[1]).toMatchObject({ id: 'out', payee: 'Mono' });
  });

  it('removes only the hand-made side of a transfer with one imported side', () => {
    const sent = record({ id: 'sent', amount: -1000, payee: '', transferId: 'y' });
    const got = record({
      id: 'got',
      accountId: 'sav',
      amount: 1000,
      payee: '',
      transferId: 'y',
      importHash: 'h-got',
    });
    const mixed = { transactions: [sent, got], accounts };
    const fromSent = editorChanges(sent, mixed, { kind: 'transaction', input: plain });
    expect(fromSent.remove?.transactions).toEqual([]);
    expect(fromSent.save?.transactions?.map((side) => side.id)).toEqual(['sent', 'got']);
    const fromGot = editorChanges(got, mixed, {
      kind: 'transaction',
      input: { ...plain, accountId: 'sav', amount: 1000 },
    });
    expect(fromGot.remove?.transactions).toEqual(['sent']);
    expect(fromGot.save?.transactions?.map((side) => side.id)).toEqual(['got']);
  });

  it('removes the other side of a hand-made transfer when it becomes a plain transaction', () => {
    const sent = record({ id: 'sent', amount: -1000, payee: '', transferId: 'y' });
    const got = record({ id: 'got', accountId: 'sav', amount: 1000, payee: '', transferId: 'y' });
    const changes = editorChanges(
      sent,
      { transactions: [sent, got], accounts },
      { kind: 'transaction', input: plain },
    );
    expect(changes.remove?.transactions).toEqual(['got']);
    const fromGot = editorChanges(
      got,
      { transactions: [sent, got], accounts },
      { kind: 'transaction', input: { ...plain, accountId: 'sav', amount: 1000 } },
    );
    expect(fromGot.remove?.transactions).toEqual(['sent']);
  });
});

describe('the bank text of an imported transaction', () => {
  const texts = { out: 'to savings', in: 'from current', refund: 'shop' };
  const withText = (transaction: Transaction) => ({
    ...transaction,
    bankText: texts[transaction.id as keyof typeof texts],
  });
  const fromFile = {
    transactions: [withText(out), withText(into), coffee, withText(refund)],
    accounts,
  };
  const textOf = (changes: StorageChanges, id: string) =>
    changes.save?.transactions?.find((saved) => saved.id === id)?.bankText;

  it('stays through a plain edit', () => {
    const changes = editorChanges(withText(refund), fromFile, {
      kind: 'transaction',
      input: {
        accountId: 'sav',
        date: '2026-12-04',
        amount: 2500,
        payee: 'Shop',
        categoryId: null,
      },
    });
    expect(textOf(changes, 'refund')).toBe('shop');
  });

  it('stays when the transaction becomes a transfer side, and when it turns back', () => {
    const toTransfer = editorChanges(withText(refund), fromFile, {
      kind: 'transfer',
      input: {
        fromAccountId: 'cur',
        toAccountId: 'sav',
        amount: 2000,
        received: null,
        date: '2026-12-03',
      },
    });
    expect(textOf(toTransfer, 'refund')).toBe('shop');

    const back = editorChanges(withText(into), fromFile, {
      kind: 'transaction',
      input: {
        accountId: 'sav',
        date: '2026-12-01',
        amount: 5000,
        payee: 'Gift',
        categoryId: null,
      },
    });
    expect(textOf(back, 'in')).toBe('from current');
    expect(textOf(back, 'out')).toBe('to savings');
  });

  it('stays on a side left behind when the other account is deleted', () => {
    const { save } = accountDeletion(accounts[0] as Account, fromFile.transactions);
    expect(save.find((side) => side.id === 'in')?.bankText).toBe('from current');
  });
});
