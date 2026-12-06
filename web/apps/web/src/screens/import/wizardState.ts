import {
  cellValue,
  checkCurrency,
  parseBankAmount,
  parseBankDate,
  type BalancePoint,
  type BankDateFormat,
  type Currency,
  type NamedDraft,
  type ImportPreset,
  type ImportRow,
} from '@pillowfund/core';
import type { ReadResult } from './importClient';

export interface LoadedFile {
  name: string;
  header: string[];
  cells: string[][];
}

/** Problems that stop a file at Upload. Currency problems are worked out from the account. */
export type UploadProblem = 'tooLarge' | 'empty' | 'unreadable' | 'failed';

export type FileRead = Extract<ReadResult, { kind: 'read' }>;

export interface Mapping {
  date: number | null;
  amount: number | null;
  payee: number | null;
  note: number | null;
  dateFormat: BankDateFormat;
  decimalSeparator: '.' | ',';
  currency: Currency | null;
  remember: boolean;
}

export type WizardState =
  | { step: 'upload'; accountId: string; file: null; problem: UploadProblem | null }
  | {
      step: 'upload';
      accountId: string;
      file: LoadedFile;
      /** `null` until an unrecognized file is mapped. */
      read: FileRead | null;
      group: string | null;
      mapping: Mapping | null;
    }
  | { step: 'map'; accountId: string; file: LoadedFile; mapping: Mapping }
  | {
      step: 'review';
      accountId: string;
      file: LoadedFile;
      read: FileRead;
      group: string | null;
      /** How the file was mapped, or `null` when its format was recognized. */
      mapping: Mapping | null;
      drafts: NamedDraft[];
      /** The file's balance, offered as the account's new starting point. */
      startingPoint: BalancePoint | null;
      useStartingPoint: boolean;
    };

/** Whether closing should ask first: once a file is loaded. */
export function hasWork(state: WizardState): boolean {
  return state.file !== null;
}

/** The rows going into the account: all of them, or the chosen group's (a Revolut product). */
export function rowsOf(read: FileRead, group: string | null): ImportRow[] {
  return inGroup(read.rows, group);
}

/** The file's pending payments for the account, as `rowsOf` picks its rows. */
export function pendingOf(read: FileRead, group: string | null): ImportRow[] {
  return inGroup(read.pending, group);
}

function inGroup(rows: ImportRow[], group: string | null): ImportRow[] {
  return group === null ? rows : rows.filter((row) => row.group === group);
}

export type CurrencyProblem =
  { kind: 'unsupported'; code: string } | { kind: 'mismatch'; fileCurrency: Currency };

/**
 * Why these rows can't go into an account in `currency`, if they can't. A file that doesn't say
 * its currency is taken to be in the account's.
 */
export function currencyProblem(
  rows: readonly ImportRow[],
  currency: Currency,
): CurrencyProblem | null {
  const check = checkCurrency(rows, currency);
  return check.kind === 'mismatch' || check.kind === 'unsupported' ? check : null;
}

const dateFormats: BankDateFormat[] = ['YYYY-MM-DD', 'DD.MM.YYYY'];
const amountNames = /amount|sum|suma|сума|summa/i;
/** Enough rows to judge a column by, without reading a long file twice. */
const sampleSize = 20;

/**
 * A first guess from the header and the first rows. Dates first, because "29.11.2026" also
 * reads as an amount when commas are decimals. Whatever it can't tell is left for the user.
 */
export function guessMapping(
  header: readonly string[],
  cells: readonly (readonly string[])[],
  accountCurrency: Currency,
): Mapping {
  const columns = header.map((_, index) =>
    cells
      .slice(0, sampleSize)
      .map((row) => cellValue(row[index] ?? ''))
      .filter((value) => value !== ''),
  );
  const indexes = columns.map((_, index) => index);
  const all = (index: number, test: (value: string) => boolean) => {
    const values = columns[index] ?? [];
    return values.length > 0 && values.every(test);
  };

  let dateFormat: BankDateFormat = 'YYYY-MM-DD';
  const date = indexes.find((index) =>
    dateFormats.some((format) => {
      if (!all(index, (value) => parseBankDate(value, format) !== null)) return false;
      dateFormat = format;
      return true;
    }),
  );

  const decimalSeparator = guessSeparator(columns.flat());
  const numeric = indexes.filter(
    (index) =>
      index !== date && all(index, (value) => parseBankAmount(value, decimalSeparator) !== null),
  );
  const amount =
    numeric.find((index) => amountNames.test(header[index] ?? '')) ?? numeric[0] ?? null;

  const payee = indexes.find(
    (index) =>
      index !== date && !numeric.includes(index) && all(index, (value) => /\p{L}/u.test(value)),
  );

  return {
    date: date ?? null,
    amount,
    payee: payee ?? null,
    note: null,
    dateFormat,
    decimalSeparator,
    currency: accountCurrency,
    remember: true,
  };
}

/** The separator before one or two final digits, as in "4,80" or "1,250.00". */
function guessSeparator(values: readonly string[]): '.' | ',' {
  let commas = 0;
  let dots = 0;
  for (const value of values) {
    const match = /^[-+−]?[\d\s.,']*\d([.,])\d{1,2}$/.exec(value);
    if (match?.[1] === ',') commas += 1;
    else if (match?.[1] === '.') dots += 1;
  }
  return commas > dots ? ',' : '.';
}

type Required = 'date' | 'amount' | 'payee';
export type MappingProblems = Partial<Record<Required | 'currency', 'required' | 'same'>>;

/** Problems that block Continue on the Map step, by field. */
export function mappingProblems(mapping: Mapping): MappingProblems {
  const problems: MappingProblems = {};
  const fields: Required[] = ['date', 'amount', 'payee'];
  for (const field of fields) {
    const column = mapping[field];
    if (column === null) problems[field] = 'required';
    else if (fields.some((other) => other !== field && mapping[other] === column)) {
      problems[field] = 'same';
    }
  }
  if (mapping.currency === null) problems.currency = 'required';
  return problems;
}

const maxPresetName = 60;

/** The preset a finished mapping saves. Call only when `mappingProblems` is empty. */
export function mappingPreset(
  id: string,
  fileName: string,
  header: string[],
  mapping: Mapping,
): ImportPreset {
  const { date, amount, payee, note, currency } = mapping;
  if (date === null || amount === null || payee === null) {
    throw new Error('The mapping is incomplete');
  }
  return {
    id,
    name: presetName(fileName),
    header,
    columns: { date, amount, payee, ...(note !== null && { note }) },
    dateFormat: mapping.dateFormat,
    decimalSeparator: mapping.decimalSeparator,
    ...(currency !== null && { currency }),
  };
}

/** "my-bank_2026-11-01_2026-11-30.csv" → "my-bank": exports often end with their period. */
function presetName(fileName: string): string {
  const base = fileName.replace(/\.[^.]*$/, '').trim();
  const withoutDates = base.replace(/[\s_-]*\d[\d\s._-]*$/, '').trim();
  return (withoutDates === '' ? base : withoutDates).slice(0, maxPresetName);
}
