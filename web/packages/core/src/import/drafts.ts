import { nextDay, previousDay } from '../model/dates.ts';
import type { IsoDate, Transaction } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import { importHash } from './hash.ts';
import type { ImportRow } from './types.ts';
import { supportedCurrency } from './values.ts';

export type DraftReason = 'duplicate' | 'addedByHand' | 'otherCurrency' | 'unsupportedCurrency';

/** A row as the Review step shows it. */
export interface ImportDraft {
  row: ImportRow;
  importHash: string;
  /** Ticked for import. Starts unticked when there's a reason. */
  include: boolean;
  reason?: DraftReason;
  /** The existing transaction a `duplicate` or `addedByHand` draft matches. */
  matchId?: string;
}

export interface DraftInput {
  formatId: string;
  rows: readonly ImportRow[];
  accountCurrency: Currency;
  /** The target account's transactions. */
  existing: readonly Transaction[];
}

/**
 * The rows as drafts for the Review step: each with its import hash, ticked unless it's in
 * another currency, already imported, or looks like one entered by hand (same amount within a
 * day; each of those matches one row at most). A row whose file doesn't say its currency is
 * in the account's.
 */
export async function draftImport(input: DraftInput): Promise<ImportDraft[]> {
  const occurrences = new Map<string, number>();
  const hashed = await Promise.all(
    input.rows.map(async (row) => {
      const occurrence = occurrences.get(row.key) ?? 0;
      occurrences.set(row.key, occurrence + 1);
      return { row, hash: await importHash(input.formatId, row.key, occurrence) };
    }),
  );

  const imported = new Map<string, string>();
  for (const transaction of input.existing) {
    if (transaction.importHash !== undefined) imported.set(transaction.importHash, transaction.id);
  }
  const byHand = input.existing.filter((transaction) => transaction.importHash === undefined);
  const claimed = new Set<string>();

  return hashed.map(({ row, hash }): ImportDraft => {
    const base = { row, importHash: hash };
    const currency = row.currency === '' ? input.accountCurrency : row.currency;
    if (currency !== input.accountCurrency) {
      const reason = supportedCurrency(currency) ? 'otherCurrency' : 'unsupportedCurrency';
      return { ...base, include: false, reason };
    }
    const duplicate = imported.get(hash);
    if (duplicate !== undefined) {
      return { ...base, include: false, reason: 'duplicate', matchId: duplicate };
    }
    const match = byHand.find(
      (transaction) =>
        !claimed.has(transaction.id) &&
        transaction.amount === row.amount &&
        withinADay(transaction.date, row.date),
    );
    if (match) {
      claimed.add(match.id);
      return { ...base, include: false, reason: 'addedByHand', matchId: match.id };
    }
    return { ...base, include: true };
  });
}

function withinADay(a: IsoDate, b: IsoDate): boolean {
  return a === b || previousDay(a) === b || nextDay(a) === b;
}
