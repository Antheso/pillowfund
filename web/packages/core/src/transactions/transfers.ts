import { isIsoDate, now } from '../model/dates.ts';
import { newId } from '../model/ids.ts';
import type { Account, IsoDate, Transaction } from '../model/types.ts';
import { isCents, type Cents } from '../money/money.ts';
import { editTransaction, maxNoteLength, type TransactionInput } from './transactions.ts';

/** What someone fills in to move money between two of their accounts. */
export interface TransferInput {
  fromAccountId: string;
  toAccountId: string;
  /** Sent, in the from account's currency; positive. */
  amount: Cents;
  /** Arrived, in the to account's currency; only used when the two currencies differ. */
  received: Cents | null;
  date: IsoDate;
  note?: string | undefined;
}

export type TransferProblems = Partial<
  Record<keyof TransferInput, 'required' | 'invalid' | 'same'>
>;

/** Saves and deletes that together apply an edit. */
export interface TransferChanges {
  save: Transaction[];
  remove: string[];
}

/** What's wrong with the input, field by field; empty when it can be saved. */
export function transferProblems(
  input: TransferInput,
  accounts: readonly Account[],
): TransferProblems {
  const problems: TransferProblems = {};
  if (input.fromAccountId === '') problems.fromAccountId = 'required';
  if (input.toAccountId === '') problems.toAccountId = 'required';
  else if (input.toAccountId === input.fromAccountId) problems.toAccountId = 'same';
  const amountProblem = positiveCentsProblem(input.amount);
  if (amountProblem) problems.amount = amountProblem;
  if (needsReceived(input, accounts)) {
    const receivedProblem = positiveCentsProblem(input.received);
    if (receivedProblem) problems.received = receivedProblem;
  }
  if (!isIsoDate(input.date)) problems.date = 'invalid';
  if ((input.note?.trim().length ?? 0) > maxNoteLength) problems.note = 'invalid';
  return problems;
}

/**
 * The two sides of a transfer: money out of one account and into the other, linked by a
 * shared `transferId`. Pass `existing` to edit a transfer (its sides keep their IDs, link and
 * import hashes) or to turn a plain transaction into one (it becomes the side its amount's
 * sign matches).
 */
export function transferRecords(
  input: TransferInput,
  accounts: readonly Account[],
  existing: readonly Transaction[] = [],
): TransferChanges {
  const problems = transferProblems(input, accounts);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid transfer: ${JSON.stringify(problems)}`);
  }
  const oldFrom = existing.find((side) => side.amount < 0);
  const oldTo = existing.find((side) => side.amount > 0);
  const transferId = (oldFrom ?? oldTo)?.transferId ?? newId();
  const createdAt = (oldFrom ?? oldTo)?.createdAt ?? now();
  const note = input.note?.trim() ?? '';
  const received = needsReceived(input, accounts) ? (input.received ?? 0) : input.amount;

  const side = (old: Transaction | undefined, accountId: string, amount: Cents): Transaction => ({
    id: old?.id ?? newId(),
    createdAt: old?.createdAt ?? createdAt,
    accountId,
    date: input.date,
    amount,
    payee: '',
    categoryId: null,
    transferId,
    ...(note !== '' && { note }),
    ...(old?.importHash !== undefined && { importHash: old.importHash }),
    ...(old?.importId !== undefined && { importId: old.importId }),
  });

  const save = [
    side(oldFrom, input.fromAccountId, -input.amount),
    side(oldTo, input.toAccountId, received),
  ];
  const kept = new Set(save.map((record) => record.id));
  return { save, remove: existing.map((old) => old.id).filter((id) => !kept.has(id)) };
}

/** Both sides of the transfer `side` belongs to, as far as they're in `transactions`. */
export function transferSides(
  side: Transaction,
  transactions: readonly Transaction[],
): { from: Transaction | undefined; to: Transaction | undefined } {
  const sides = transactions.filter((transaction) => transaction.transferId === side.transferId);
  return {
    from: sides.find((transaction) => transaction.amount < 0),
    to: sides.find((transaction) => transaction.amount > 0),
  };
}

/**
 * Turns one side of a transfer back into a plain transaction with the edited fields. An
 * imported other side stays in its account as a plain transaction named after the account
 * this side is saved to, as the bank still shows it; a hand-made one is removed.
 */
export function leaveTransfer(
  side: Transaction,
  sides: readonly Transaction[],
  input: TransactionInput,
  accounts: readonly Account[],
): TransferChanges {
  const unlinked: Transaction = {
    id: side.id,
    createdAt: side.createdAt,
    accountId: side.accountId,
    date: side.date,
    amount: side.amount,
    payee: side.payee,
    categoryId: side.categoryId,
    ...(side.importHash !== undefined && { importHash: side.importHash }),
    ...(side.importId !== undefined && { importId: side.importId }),
  };
  const others = sides.filter((other) => other.id !== side.id);
  const name = accounts.find((account) => account.id === input.accountId)?.name ?? '';
  const imported = others
    .filter((other) => other.importHash !== undefined)
    .map((other) => unlinkedSide(other, name));
  return {
    save: [editTransaction(unlinked, input), ...imported],
    remove: others.filter((other) => other.importHash === undefined).map((other) => other.id),
  };
}

/** A transfer side as a plain transaction in its own account, with no category. */
export function unlinkedSide(side: Transaction, payee: string): Transaction {
  const plain: Transaction = { ...side, payee, categoryId: null };
  delete plain.transferId;
  return plain;
}

function needsReceived(input: TransferInput, accounts: readonly Account[]): boolean {
  return differentCurrencies(input.fromAccountId, input.toAccountId, accounts);
}

/** Whether both accounts are known and hold different currencies. */
export function differentCurrencies(
  accountId: string,
  otherId: string,
  accounts: readonly Account[],
): boolean {
  const currencyOf = (id: string) => accounts.find((account) => account.id === id)?.currency;
  const currency = currencyOf(accountId);
  const other = currencyOf(otherId);
  return currency !== undefined && other !== undefined && currency !== other;
}

function positiveCentsProblem(value: Cents | null): 'required' | 'invalid' | undefined {
  if (value === null || value === 0) return 'required';
  if (!isCents(value) || value < 0) return 'invalid';
  return undefined;
}
