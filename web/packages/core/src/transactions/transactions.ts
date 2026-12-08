import { isIsoDate, now } from '../model/dates.ts';
import { newId } from '../model/ids.ts';
import type { IsoDate, Transaction } from '../model/types.ts';
import { isCents, type Cents } from '../money/money.ts';

/** What someone fills in to add a transaction by hand. */
export interface TransactionInput {
  accountId: string;
  date: IsoDate;
  /** Negative = money out, in the account's currency. */
  amount: Cents;
  payee: string;
  categoryId: string | null;
  /** Optional; an empty note isn't stored. */
  note?: string | undefined;
}

export type TransactionProblems = Partial<Record<keyof TransactionInput, 'required' | 'invalid'>>;

/** Longest payee, so lists stay readable. Bank exports rarely come close. */
export const maxPayeeLength = 100;

/** Longest note: a sentence or two, not a diary. */
export const maxNoteLength = 500;

/** What's wrong with the input, field by field; empty when it can be saved. */
export function transactionProblems(input: TransactionInput): TransactionProblems {
  const problems: TransactionProblems = {};
  if (input.accountId === '') problems.accountId = 'required';
  if (!isIsoDate(input.date)) problems.date = 'invalid';
  // A zero amount moves no money, so it's almost certainly a typo.
  if (!isCents(input.amount)) problems.amount = 'invalid';
  else if (input.amount === 0) problems.amount = 'required';
  const payee = input.payee.trim();
  if (payee === '') problems.payee = 'required';
  else if (payee.length > maxPayeeLength) problems.payee = 'invalid';
  if (input.categoryId === '') problems.categoryId = 'invalid';
  if ((input.note?.trim().length ?? 0) > maxNoteLength) problems.note = 'invalid';
  return problems;
}

/** A new transaction from valid input (check `transactionProblems` first). */
export function newTransaction(input: TransactionInput): Transaction {
  const problems = transactionProblems(input);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid transaction: ${JSON.stringify(problems)}`);
  }
  return { id: newId(), createdAt: now(), ...fieldsFrom(input) };
}

/**
 * The transaction with the edited fields applied (check `transactionProblems` first). Keeps
 * its ID, and what the editor doesn't show: the import hash and import, and a transfer link.
 */
export function editTransaction(original: Transaction, input: TransactionInput): Transaction {
  const problems = transactionProblems(input);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid transaction: ${JSON.stringify(problems)}`);
  }
  const { id, createdAt, transferId } = original;
  return {
    id,
    createdAt,
    ...fieldsFrom(input),
    ...importFieldsOf(original),
    ...(transferId !== undefined && { transferId }),
  };
}

/** What an import stamped on a transaction, which it keeps through every edit. */
export function importFieldsOf(
  transaction: Transaction | undefined,
): Pick<Transaction, 'importHash' | 'importId' | 'bankText'> {
  const { importHash, importId, bankText } = transaction ?? {};
  return {
    ...(importHash !== undefined && { importHash }),
    ...(importId !== undefined && { importId }),
    ...(bankText !== undefined && { bankText }),
  };
}

/** A transaction's own fields from input: trimmed, with an empty note left out. */
export function fieldsFrom(input: TransactionInput): Omit<Transaction, 'id' | 'createdAt'> {
  const note = input.note?.trim() ?? '';
  return {
    accountId: input.accountId,
    date: input.date,
    amount: input.amount,
    payee: input.payee.trim(),
    categoryId: input.categoryId,
    ...(note !== '' && { note }),
  };
}
