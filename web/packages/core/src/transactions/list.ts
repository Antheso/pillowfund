import { monthOf } from '../model/dates.ts';
import type { Account, Category, Transaction, YearMonth } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

/** What the Transactions screen shows: one month, optionally narrowed down. */
export interface TransactionQuery {
  month: YearMonth;
  accountId?: string | undefined;
  /** A category ID, or `uncategorized` for transactions without one. */
  categoryId?: string | undefined;
  /** Matches payee or note, ignoring case. */
  search?: string | undefined;
}

/** The category filter value for transactions without a category. */
export const uncategorized = 'none';

/** The month's matching transactions, newest first. */
export function queryTransactions(
  transactions: readonly Transaction[],
  query: TransactionQuery,
): Transaction[] {
  const search = query.search?.trim().toLowerCase() ?? '';
  return transactions
    .filter(
      (transaction) =>
        monthOf(transaction.date) === query.month &&
        (!query.accountId || transaction.accountId === query.accountId) &&
        (!query.categoryId || (transaction.categoryId ?? uncategorized) === query.categoryId) &&
        (search === '' ||
          transaction.payee.toLowerCase().includes(search) ||
          (transaction.note?.toLowerCase().includes(search) ?? false)),
    )
    .toSorted((a, b) => b.date.localeCompare(a.date));
}

/** Money in, out and the difference, in one currency. `out` is negative. */
export interface CurrencyTotals {
  currency: Currency;
  in: Cents;
  out: Cents;
  net: Cents;
}

/**
 * Totals per currency, main currency first: amounts in different currencies are never added
 * together (docs/design.md, "Currencies"). Transfers are left out: moving money between your
 * own accounts is neither income nor spending.
 */
export function totalsByCurrency(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  mainCurrency: Currency,
): CurrencyTotals[] {
  const currencyOf = new Map(accounts.map((account) => [account.id, account.currency]));
  const totals = new Map<Currency, CurrencyTotals>();
  for (const transaction of transactions) {
    const currency = currencyOf.get(transaction.accountId);
    if (!currency || transaction.transferId !== undefined) continue;
    let entry = totals.get(currency);
    if (!entry) {
      entry = { currency, in: 0, out: 0, net: 0 };
      totals.set(currency, entry);
    }
    if (transaction.amount > 0) entry.in += transaction.amount;
    else entry.out += transaction.amount;
    entry.net += transaction.amount;
  }
  return [...totals.values()].sort((a, b) =>
    a.currency === mainCurrency
      ? -1
      : b.currency === mainCurrency
        ? 1
        : a.currency.localeCompare(b.currency),
  );
}

export const groupings = ['day', 'account', 'category'] as const;
export type GroupBy = (typeof groupings)[number];

export interface TransactionGroup {
  /** A date for `day`, an account ID for `account`, a category ID or `uncategorized` for `category`. */
  key: string;
  transactions: Transaction[];
  totals: CurrencyTotals[];
}

export interface GroupOptions {
  accounts: readonly Account[];
  categories: readonly Category[];
  mainCurrency: Currency;
}

/**
 * Groups transactions (newest first, as `queryTransactions` returns them) with subtotals:
 * by day, newest day first; by account or category, by name, with uncategorized last.
 * Transactions keep their order inside each group.
 */
export function groupTransactions(
  transactions: readonly Transaction[],
  by: GroupBy,
  options: GroupOptions,
): TransactionGroup[] {
  const keyOf = (transaction: Transaction): string =>
    by === 'day'
      ? transaction.date
      : by === 'account'
        ? transaction.accountId
        : (transaction.categoryId ?? uncategorized);

  const groups = new Map<string, Transaction[]>();
  for (const transaction of transactions) {
    const key = keyOf(transaction);
    const members = groups.get(key);
    if (members) members.push(transaction);
    else groups.set(key, [transaction]);
  }

  const names = new Map<string, string>(
    by === 'account'
      ? options.accounts.map((account) => [account.id, account.name])
      : options.categories.map((category) => [category.id, category.name]),
  );
  const keys = [...groups.keys()];
  if (by === 'day') keys.sort((a, b) => b.localeCompare(a));
  else {
    keys.sort((a, b) => {
      if (a === uncategorized) return 1;
      if (b === uncategorized) return -1;
      return (names.get(a) ?? '').localeCompare(names.get(b) ?? '');
    });
  }

  return keys.map((key) => {
    const members = groups.get(key) ?? [];
    return {
      key,
      transactions: members,
      totals: totalsByCurrency(members, options.accounts, options.mainCurrency),
    };
  });
}
