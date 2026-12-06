// The domain model from docs/design.md ("Data model"). Each entity is one record, encrypted
// and synced on its own; sync metadata (field stamps, tombstones) lives in a wrapper the sync
// layer handles, so these types stay clean.

import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

/** A local calendar date, `'YYYY-MM-DD'`. Never a timestamp: no time zone surprises. */
export type IsoDate = string;

/**
 * A moment, as an ISO timestamp in UTC (`'2026-12-06T09:14:03.120Z'`), so comparing two as
 * text compares them in time.
 */
export type Timestamp = string;

/** A calendar month, `'YYYY-MM'`. */
export type YearMonth = string;

export interface Account {
  id: string;
  /** "Swedbank card" */
  name: string;
  type: 'cash' | 'checking' | 'savings' | 'credit';
  /** Its transactions are in this currency. Fixed once the account has transactions. */
  currency: Currency;
  openingBalance: Cents;
  openingDate: IsoDate;
  archived: boolean;
}

export interface Category {
  /** Fixed IDs for the default set, so two offline devices create the same records. */
  id: string;
  /** "Groceries" */
  name: string;
  /** "Food" */
  group: string;
  kind: 'expense' | 'income';
  archived: boolean;
}

export interface Transaction {
  id: string;
  accountId: string;
  date: IsoDate;
  /** Negative = money out. In the account's currency. */
  amount: Cents;
  /** Free text, autocompleted from history. */
  payee: string;
  /** `null` = uncategorized. */
  categoryId: string | null;
  note?: string;
  /** Links the two sides of a transfer. A transfer never counts as spending. */
  transferId?: string;
  /** CSV duplicate detection. */
  importHash?: string;
  /** Shared by every transaction from one import, so the import can be undone. */
  importId?: string;
  /**
   * When it was added to Pillowfund, which orders transactions within a day. Set once and
   * never changed; both sides of a transfer share one.
   */
  createdAt: Timestamp;
}

export interface Budget {
  /** Deterministic: `${month}:${categoryId}`; see `budgetId`. */
  id: string;
  month: YearMonth;
  categoryId: string;
  /** A monthly limit, no rollover. In the main currency. */
  amount: Cents;
}

export interface ImportPreset {
  /** Deterministic: a hash of the normalized header row (`presetId`), so devices merge it. */
  id: string;
  /** "Swedbank CSV" */
  name: string;
  /** The file's header row as written; recognizes the format next time. */
  header: string[];
  /** Zero-based column indexes in the bank's CSV. */
  columns: { date: number; amount: number; payee: number; note?: number };
  dateFormat: 'YYYY-MM-DD' | 'DD.MM.YYYY';
  decimalSeparator: '.' | ',';
  /** The file's currency, when known. */
  currency?: Currency;
}

/** A remembered cleanup for a bank payee name, synced like any record. */
export interface PayeeRule {
  /** Deterministic: a hash of the normalized bank text. */
  id: string;
  /** "rimi lietuva": as the bank writes it, normalized. */
  match: string;
  /** "Rimi": the clean name shown in the app. */
  payee: string;
  /** Remembered category, if any. */
  categoryId?: string;
}

/** The single record of app settings. */
export interface Settings {
  id: typeof SETTINGS_ID;
  /** Optional, for the greeting. Lives only in this encrypted record. */
  name?: string;
  /** Budgets and totals are in this currency. */
  mainCurrency: Currency;
  /** 1, or payday (e.g. 25) to budget payday to payday. */
  monthStartDay: number;
}

export const SETTINGS_ID = 'settings';

/** Settings before the user changes anything; first setup picks the main currency. */
export function defaultSettings(mainCurrency: Currency): Settings {
  return { id: SETTINGS_ID, mainCurrency, monthStartDay: 1 };
}

/** Every kind of record, keyed by the collection it's stored in. */
export interface Entities {
  accounts: Account;
  categories: Category;
  transactions: Transaction;
  budgets: Budget;
  importPresets: ImportPreset;
  payeeRules: PayeeRule;
  settings: Settings;
}

export type CollectionName = keyof Entities;

export const collectionNames = [
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'importPresets',
  'payeeRules',
  'settings',
] as const satisfies readonly CollectionName[];
