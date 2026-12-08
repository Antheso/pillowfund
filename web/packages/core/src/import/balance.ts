import type { Account } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';
import type { BalancePoint, ImportRow, StatedBalance } from './types.ts';

/**
 * The latest end-of-day balance a file gives for an account in `currency`: the balance after
 * its last transaction, at the end of its latest date, or a balance the file states outright.
 * The last transaction is the one no other row's balance starts from, as files list rows in
 * the order they completed, not the dates Pillowfund files them under. When repeated balances
 * hide it, the row at the file's newest end is taken; `null` when that's unclear too, or while
 * a payment from that day or before is still pending.
 */
export function fileBalance(
  file: {
    rows: readonly ImportRow[];
    stated: readonly StatedBalance[];
    pending?: readonly ImportRow[];
  },
  currency: Currency,
): BalancePoint | null {
  const inCurrency = (item: { currency: string }) =>
    item.currency === '' || item.currency === currency;
  const points: BalancePoint[] = file.stated
    .filter(inCurrency)
    .map(({ date, balance }) => ({ date, balance }));
  const own = file.rows.filter(inCurrency);
  const last = finalRow(own.filter(hasBalance));
  if (last) {
    const date = own.reduce((latest, row) => (row.date > latest ? row.date : latest), last.date);
    points.push({ date, balance: last.balance });
  }
  const latest = points.reduce<BalancePoint | null>(
    (found, point) => (found === null || point.date > found.date ? point : found),
    null,
  );
  // Once it completes, a pending payment from then on would sit before the starting point.
  const pending = (file.pending ?? []).filter(inCurrency);
  if (latest && pending.some((row) => row.date <= latest.date)) return null;
  return latest;
}

type WithBalance = ImportRow & { balance: Cents };

function hasBalance(row: ImportRow): row is WithBalance {
  return row.balance !== undefined;
}

/** The row the file's balance ends on: see `fileBalance`. */
function finalRow(rows: readonly WithBalance[]): WithBalance | undefined {
  const starts = new Set(rows.map((row) => row.balance - row.amount));
  const ends = rows.filter((row) => !starts.has(row.balance));
  if (ends.length === 1) return ends[0];
  const first = rows[0];
  const final = rows.at(-1);
  if (first === undefined || final === undefined || first.date === final.date) return undefined;
  return first.date > final.date ? first : final;
}

/**
 * The file's balance as a new starting point for `account`, unless it's the one it has, or
 * older: starting earlier would count transactions Pillowfund may not have.
 */
export function startingPointOffer(
  account: Account,
  point: BalancePoint | null,
): BalancePoint | null {
  if (point === null || point.date < account.openingDate) return null;
  if (point.date === account.openingDate && point.balance === account.openingBalance) return null;
  return point;
}

/** `account` restarted from an accepted starting point: that balance, on that date. */
export function startAccountFrom(account: Account, point: BalancePoint): Account {
  return { ...account, openingBalance: point.balance, openingDate: point.date };
}
