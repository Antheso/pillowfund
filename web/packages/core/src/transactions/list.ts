import { budgetMonthDates } from '../model/budgetMonth.ts';
import type { Account, Category, Transaction, YearMonth } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

/** What the Transactions screen shows: one month, optionally narrowed down. */
export interface TransactionQuery {
  /** A budget month, as `monthStartDay` (from Settings) lays it out. */
  month: YearMonth;
  monthStartDay: number;
  accountId?: string | undefined;
  /** A category ID, or `uncategorized` for transactions without one. Hides transfers. */
  categoryId?: string | undefined;
  /** Matches payee or note, ignoring case. */
  search?: string | undefined;
}

/** The category filter value for transactions without a category. */
export const uncategorized = 'none';

/** Newest first: by date, then the latest added first within a day. */
export function newestFirst(a: Transaction, b: Transaction): number {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
}

/** The month's matching transactions, newest first. */
export function queryTransactions(
  transactions: readonly Transaction[],
  query: TransactionQuery,
): Transaction[] {
  const search = query.search?.trim().toLowerCase() ?? '';
  const { first, last } = budgetMonthDates(query.month, query.monthStartDay);
  return transactions
    .filter(
      (transaction) =>
        transaction.date >= first &&
        transaction.date <= last &&
        (!query.accountId || transaction.accountId === query.accountId) &&
        (!query.categoryId ||
          (transaction.transferId === undefined &&
            (transaction.categoryId ?? uncategorized) === query.categoryId)) &&
        (search === '' ||
          transaction.payee.toLowerCase().includes(search) ||
          (transaction.note?.toLowerCase().includes(search) ?? false)),
    )
    .toSorted(newestFirst);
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

/** The group key for transfers when grouping by category; it comes last. */
export const transfersGroup = 'transfers';

/**
 * A row in a transaction list. A transfer is one row when both its sides are shown on the
 * same day; `from` and `to` are its sides as far as they're known, shown or not.
 */
export type ListItem =
  | { kind: 'transaction'; transaction: Transaction }
  | {
      kind: 'transfer';
      key: string;
      shown: Transaction[];
      from: Transaction | undefined;
      to: Transaction | undefined;
    };

/**
 * Rows for `transactions`, in their order. Both sides of a transfer on the same day become one
 * row where the first of them was, unless `joinTransfers` is false; `all` is where the other
 * side of a lone one is looked up.
 */
export function listItems(
  transactions: readonly Transaction[],
  all: readonly Transaction[],
  joinTransfers = true,
): ListItem[] {
  const used = new Set<string>();
  const items: ListItem[] = [];
  for (const transaction of transactions) {
    if (used.has(transaction.id)) continue;
    const { transferId } = transaction;
    if (transferId === undefined) {
      items.push({ kind: 'transaction', transaction });
      continue;
    }
    const partner = joinTransfers
      ? transactions.find(
          (other) =>
            other.transferId === transferId &&
            other.id !== transaction.id &&
            other.date === transaction.date &&
            !used.has(other.id),
        )
      : undefined;
    const shown = partner
      ? [transaction, partner].sort((a, b) => a.amount - b.amount)
      : [transaction];
    for (const side of shown) used.add(side.id);
    const sides = all.filter((other) => other.transferId === transferId);
    items.push({
      kind: 'transfer',
      key: shown.map((side) => side.id).join(':'),
      shown,
      from: sides.find((side) => side.amount < 0),
      to: sides.find((side) => side.amount > 0),
    });
  }
  return items;
}

export interface TransactionGroup {
  /**
   * A date for `day`, an account ID for `account`, and for `category` a category ID,
   * `uncategorized` or `transfersGroup`.
   */
  key: string;
  items: ListItem[];
  totals: CurrencyTotals[];
}

export interface GroupOptions {
  accounts: readonly Account[];
  categories: readonly Category[];
  mainCurrency: Currency;
  /** Every transaction, to find the other side of a transfer that isn't shown. */
  all: readonly Transaction[];
}

/**
 * Groups transactions (newest first, as `queryTransactions` returns them) into rows with
 * subtotals: by day, newest day first; by account or category, by name, with uncategorized
 * and then transfers last. Rows keep their order inside each group. By account, the two sides
 * of a transfer stay apart, each under its own account.
 */
export function groupTransactions(
  transactions: readonly Transaction[],
  by: GroupBy,
  options: GroupOptions,
): TransactionGroup[] {
  const keyOf = (item: ListItem): string => {
    if (item.kind === 'transfer') {
      const [first] = item.shown as [Transaction];
      return by === 'day' ? first.date : by === 'account' ? first.accountId : transfersGroup;
    }
    const { transaction } = item;
    return by === 'day'
      ? transaction.date
      : by === 'account'
        ? transaction.accountId
        : (transaction.categoryId ?? uncategorized);
  };

  const groups = new Map<string, ListItem[]>();
  for (const item of listItems(transactions, options.all, by !== 'account')) {
    const key = keyOf(item);
    const members = groups.get(key);
    if (members) members.push(item);
    else groups.set(key, [item]);
  }

  const names = new Map<string, string>(
    by === 'account'
      ? options.accounts.map((account) => [account.id, account.name])
      : options.categories.map((category) => [category.id, category.name]),
  );
  const last = [uncategorized, transfersGroup];
  const keys = [...groups.keys()];
  if (by === 'day') keys.sort((a, b) => b.localeCompare(a));
  else {
    keys.sort((a, b) => {
      const rankA = last.indexOf(a);
      const rankB = last.indexOf(b);
      if (rankA !== -1 || rankB !== -1) return rankA - rankB;
      return (names.get(a) ?? '').localeCompare(names.get(b) ?? '');
    });
  }

  return keys.map((key) => {
    const items = groups.get(key) ?? [];
    const members = items.flatMap((item) =>
      item.kind === 'transaction' ? [item.transaction] : item.shown,
    );
    return {
      key,
      items,
      totals: totalsByCurrency(members, options.accounts, options.mainCurrency),
    };
  });
}
