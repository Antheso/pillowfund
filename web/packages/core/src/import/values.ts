import { isIsoDate } from '../model/dates.ts';
import type { ImportPreset, IsoDate } from '../model/types.ts';
import { currencies, type Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

/** A cell's text, trimmed. Monobank writes an em dash for "nothing", so dashes read as empty. */
export function cellValue(text: string): string {
  const trimmed = text.trim();
  return trimmed === '—' || trimmed === '–' ? '' : trimmed;
}

/** Reads a row's cells by header name. Missing cells, as in ragged rows, read as `''`. */
export function cellReader(
  header: readonly string[],
  cells: readonly string[],
): (name: string) => string {
  return (name) => cellValue(cells[header.indexOf(name)] ?? '');
}

/**
 * An amount from a bank file, in cents. Stricter than `parseMoney`, which reads what people
 * type: the decimal separator is known, the other one only groups thousands, and at most two
 * decimals are allowed.
 */
export function parseBankAmount(text: string, decimalSeparator: '.' | ','): Cents | null {
  const grouping = decimalSeparator === '.' ? ',' : '.';
  let value = text.replace(/[\s']/g, '').replaceAll(grouping, '');
  let sign = 1;
  if (value.startsWith('-') || value.startsWith('−')) {
    sign = -1;
    value = value.slice(1);
  } else if (value.startsWith('+')) {
    value = value.slice(1);
  }
  const [whole = '', fraction = '', ...rest] = value.split(decimalSeparator);
  if (rest.length > 0 || !/^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null;
  const cents = Number(whole + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return cents === 0 ? 0 : sign * cents;
}

export type BankDateFormat = ImportPreset['dateFormat'];

/** A bank date as `'YYYY-MM-DD'`, ignoring any time after it; `null` if it isn't a real date. */
export function parseBankDate(text: string, format: BankDateFormat): IsoDate | null {
  const date = text.trim().split(/[\sT]/)[0] ?? '';
  let iso = date;
  if (format === 'DD.MM.YYYY') {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
    if (!match) return null;
    iso = `${match[3]}-${match[2]}-${match[1]}`;
  }
  return isIsoDate(iso) ? iso : null;
}

/** ISO 4217 numeric codes banks use, for the supported currencies and common neighbors. */
const numericCodes: Readonly<Record<string, string>> = {
  '978': 'EUR',
  '980': 'UAH',
  '840': 'USD',
  '826': 'GBP',
  '985': 'PLN',
  '203': 'CZK',
  '348': 'HUF',
  '946': 'RON',
  '975': 'BGN',
  '752': 'SEK',
  '578': 'NOK',
  '208': 'DKK',
  '756': 'CHF',
};

/** A currency cell as a letter code: `'eur'` → `'EUR'`, `'980'` → `'UAH'`, empty → `''`. */
export function currencyCode(text: string): string {
  const value = cellValue(text).toUpperCase();
  return numericCodes[value] ?? value;
}

export function supportedCurrency(code: string): Currency | null {
  return currencies.find((currency) => currency === code) ?? null;
}

/** Joins the parts of a row key with the unit separator, which bank text never contains. */
export function joinKey(...parts: string[]): string {
  return parts.join('\u001f');
}
