import { isIsoDate } from '../model/dates.ts';
import { newId } from '../model/ids.ts';
import type { Account, IsoDate, Transaction } from '../model/types.ts';
import { currencies, type Currency } from '../money/currency.ts';
import { isCents, type Cents } from '../money/money.ts';
import { unlinkedSide } from '../transactions/transfers.ts';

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

/** Accounts in name order, as lists and selects show them. */
export function accountsByName(accounts: readonly Account[]): Account[] {
  return accounts.toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * The accounts to offer for a record: the active ones by name, plus the archived ones in
 * `keep` (the ones the record already uses, so editing it doesn't drop them).
 */
export function accountChoices(
  accounts: readonly Account[],
  keep: Iterable<string> = [],
): Account[] {
  const kept = new Set(keep);
  return accountsByName(accounts.filter((account) => !account.archived || kept.has(account.id)));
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
 * The account's balance: the opening balance plus every transaction after the opening date.
 * The opening balance is what the bank showed at the end of that day, so that day's
 * transactions and older ones (imported history) are already in it. A new account starts
 * today with what the bank shows now, which already counts today's spending. Computed, never
 * stored, so it can't drift or conflict in sync.
 */
export function accountBalance(account: Account, transactions: readonly Transaction[]): Cents {
  let balance = account.openingBalance;
  for (const transaction of transactions) {
    if (transaction.accountId === account.id && transaction.date > account.openingDate) {
      balance += transaction.amount;
    }
  }
  return balance;
}

/** The account with edited fields from valid input (check `accountProblems` first). */
export function editAccount(account: Account, input: AccountInput): Account {
  const problems = accountProblems(input);
  if (Object.keys(problems).length > 0) {
    throw new Error(`Invalid account: ${JSON.stringify(problems)}`);
  }
  return { ...account, ...input, name: input.name.trim() };
}

/** What deleting an account changes. */
export interface AccountDeletion {
  /** IDs of the account's own transactions. */
  remove: string[];
  /** The other sides of its transfers, now plain transactions. */
  save: Transaction[];
}

/**
 * Deleting an account takes its transactions with it. A transfer's other side stays in its
 * own account as a plain transaction, named after the deleted account so it's still
 * recognisable, and with no category.
 */
export function accountDeletion(
  account: Account,
  transactions: readonly Transaction[],
): AccountDeletion {
  const own = transactions.filter((transaction) => transaction.accountId === account.id);
  const transferIds = new Set(own.flatMap((transaction) => transaction.transferId ?? []));
  const others = transactions.filter(
    (transaction) =>
      transaction.accountId !== account.id &&
      transaction.transferId !== undefined &&
      transferIds.has(transaction.transferId),
  );
  return {
    remove: own.map((transaction) => transaction.id),
    save: others.map((transaction) => unlinkedSide(transaction, account.name)),
  };
}
