import { isIsoDate } from '../model/dates.ts';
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
}

export type TransactionProblems = Partial<Record<keyof TransactionInput, 'required' | 'invalid'>>;

/** Longest payee, so lists stay readable. Bank exports rarely come close. */
export const maxPayeeLength = 100;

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
  return problems;
}

/** A new transaction from valid input (check `transactionProblems` first). */
export function newTransaction(input: TransactionInput): Transaction {
  const problems = transactionProblems(input);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid transaction: ${JSON.stringify(problems)}`);
  }
  return {
    id: newId(),
    accountId: input.accountId,
    date: input.date,
    amount: input.amount,
    payee: input.payee.trim(),
    categoryId: input.categoryId,
  };
}
