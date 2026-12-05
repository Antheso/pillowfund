import type { Currency } from '../money/currency.ts';
import type { ImportRow } from './types.ts';
import { supportedCurrency } from './values.ts';

export type CurrencyCheck =
  | { kind: 'ok' }
  | { kind: 'unknown' }
  | { kind: 'mismatch'; fileCurrency: Currency }
  | { kind: 'unsupported'; code: string };

/**
 * Whether a file's rows can go into an account in `accountCurrency`. Fine when any row is in
 * it (rows in other currencies are unticked as drafts); otherwise the file is in another
 * supported currency (offer a new account), an unsupported one (stop at Upload, naming it), or
 * doesn't say (ask).
 */
export function checkCurrency(
  rows: readonly ImportRow[],
  accountCurrency: Currency,
): CurrencyCheck {
  const codes = rows.map((row) => row.currency).filter((code) => code !== '');
  if (codes.length === 0) return { kind: 'unknown' };
  if (codes.includes(accountCurrency)) return { kind: 'ok' };
  const fileCurrency = codes.map(supportedCurrency).find((currency) => currency !== null);
  if (fileCurrency) return { kind: 'mismatch', fileCurrency };
  return { kind: 'unsupported', code: codes[0] ?? '' };
}

/** The groups in a file, in order (Revolut's products), for asking which one to import. */
export function groupsOf(rows: readonly ImportRow[]): string[] {
  return [...new Set(rows.flatMap((row) => (row.group === undefined ? [] : [row.group])))];
}
