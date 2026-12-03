import { isIsoDate } from '../model/dates.ts';
import { newId } from '../model/ids.ts';
import type { Account, IsoDate, Transaction } from '../model/types.ts';
import { currencies, type Currency } from '../money/currency.ts';
import { isCents, type Cents } from '../money/money.ts';

/** What someone fills in to add an account. */
export interface AccountInput {
  name: string;
  type: Account['type'];
  currency: Currency;
  openingBalance: Cents;
  openingDate: IsoDate;
}

export type AccountProblems = Partial<Record<keyof AccountInput, 'required' | 'invalid'>>;

export const accountTypes = [
  'checking',
  'savings',
  'credit',
  'cash',
] as const satisfies readonly Account['type'][];

/** Longest account name, so lists and selects stay readable. */
export const maxAccountNameLength = 60;

/** What's wrong with the input, field by field; empty when it can be saved. */
export function accountProblems(input: AccountInput): AccountProblems {
  const problems: AccountProblems = {};
  const name = input.name.trim();
  if (name === '') problems.name = 'required';
  else if (name.length > maxAccountNameLength) problems.name = 'invalid';
  if (!accountTypes.includes(input.type)) problems.type = 'invalid';
  if (!currencies.includes(input.currency)) problems.currency = 'invalid';
  if (!isCents(input.openingBalance)) problems.openingBalance = 'invalid';
  if (!isIsoDate(input.openingDate)) problems.openingDate = 'invalid';
  return problems;
}

/** A new account from valid input (check `accountProblems` first). */
export function newAccount(input: AccountInput): Account {
  const problems = accountProblems(input);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid account: ${JSON.stringify(problems)}`);
  }
  return {
    id: newId(),
    name: input.name.trim(),
    type: input.type,
    currency: input.currency,
    openingBalance: input.openingBalance,
    openingDate: input.openingDate,
    archived: false,
  };
}

/**
 * The account's balance: the opening balance plus every transaction from the opening date
 * on. The opening balance is what the bank showed at the start of that day, so older
 * transactions (imported history) are already in it. Computed, never stored, so it can't
 * drift or conflict in sync.
 */
export function accountBalance(account: Account, transactions: readonly Transaction[]): Cents {
  let balance = account.openingBalance;
  for (const transaction of transactions) {
    if (transaction.accountId === account.id && transaction.date >= account.openingDate) {
      balance += transaction.amount;
    }
  }
  return balance;
}
