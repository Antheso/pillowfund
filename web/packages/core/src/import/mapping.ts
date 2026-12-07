import type { Currency } from '../money/currency.ts';
import type { ImportPreset } from '../model/types.ts';
import { cellValue, parseBankAmount, parseBankDate, type BankDateFormat } from './values.ts';

/**
 * Which column of a file no format knows holds what, and how its values are written: what the
 * Map step asks. With `remember` on, it's saved as a preset (`mappingPreset`) for the next file.
 */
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
