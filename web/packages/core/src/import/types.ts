import type { IsoDate } from '../model/types.ts';
import type { Cents } from '../money/money.ts';

/** One transaction as a bank file describes it, before it's checked and drafted. */
export interface ImportRow {
  date: IsoDate;
  amount: Cents;
  /** Letter code such as `'EUR'`; `''` when the file doesn't say (the account decides). */
  currency: string;
  /** The bank's payee text, before cleanup. */
  text: string;
  note?: string;
  /** Identifies the row within its format, for the import hash. */
  key: string;
  /** Splits one file between accounts: Revolut's Current and Savings. */
  group?: string;
  hints?: { transfer?: boolean; mcc?: string };
  /** The account's balance right after this row, when the file shows it. */
  balance?: Cents;
}

/** An account's balance at the end of `date`, as a bank file states or shows it. */
export interface BalancePoint {
  date: IsoDate;
  balance: Cents;
}

/** A balance a file states in a row of its own, in the currency it gives. */
export interface StatedBalance extends BalancePoint {
  /** Letter code; `''` when the file doesn't say. */
  currency: string;
}

export type ReadRow =
  | { kind: 'row'; row: ImportRow }
  /** A row stating the account's balance at the end of `date`, such as an opening balance. */
  | { kind: 'balance'; stated: StatedBalance }
  /** A payment that hasn't completed: not imported, but the file's balance doesn't have it. */
  | { kind: 'pending'; row: ImportRow }
  | { kind: 'skip' }
  | { kind: 'invalid' };

/** How to read one bank's CSV: bundled formats are code, a user's preset becomes one too. */
export interface BankFormat {
  /** Stable, since it's part of every import hash: `'revolut'`, or a preset's ID. */
  id: string;
  matches(header: readonly string[]): boolean;
  /** The file's currency when the header names it (Monobank's "(UAH)"). */
  currency(header: readonly string[]): string | null;
  read(cells: readonly string[], header: readonly string[]): ReadRow;
}
