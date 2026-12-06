import type { Account, IsoDate } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';
import type { ImportRow } from './types.ts';

/** An account's balance at the end of `date`, as a bank file states or shows it. */
export interface BalancePoint {
  date: IsoDate;
  balance: Cents;
}

/**
 * The latest end-of-day balance a file gives for an account in `currency`: the balance after
 * its last transaction, at the end of its latest date, or a balance the file states outright.
 * The last transaction is the one no other row's balance starts from, as files list rows in
 * the order they completed, not the dates Pillowfund files them under. When repeated balances
 * hide it, the row at the file's newest end is taken; `null` when that's unclear too.
 */
export function fileBalance(
  rows: readonly ImportRow[],
  stated: readonly BalancePoint[],
  currency: Currency,
): BalancePoint | null {
  const points = [...stated];
  const own = rows.filter((row) => row.currency === '' || row.currency === currency);
  const last = lastRow(own.filter((row) => row.balance !== undefined));
  if (last?.balance !== undefined) {
    const date = own.reduce((latest, row) => (row.date > latest ? row.date : latest), last.date);
    points.push({ date, balance: last.balance });
  }
  return points.reduce<BalancePoint | null>(
    (latest, point) => (latest === null || point.date > latest.date ? point : latest),
    null,
  );
}

function lastRow(rows: readonly ImportRow[]): ImportRow | undefined {
  const starts = new Set(rows.map((row) => (row.balance ?? 0) - row.amount));
  const ends = rows.filter((row) => !starts.has(row.balance ?? 0));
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
