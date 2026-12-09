import { intlLocales, type Locale } from '../i18n/locale.ts';
import { currencyMarks, type Currency } from './currency.ts';

/**
 * Money is always an integer number of minor units, never a float: cents for EUR, kopiykas
 * for UAH. Which currency it is comes from context, usually the account.
 */
export type Cents = number;

/** True when the value can be used as an amount in cents. */
export function isCents(value: number): value is Cents {
  return Number.isSafeInteger(value);
}

export interface FormatMoneyOptions {
  /** `'always'` adds `+` to positive amounts (income, "+€2,400.00"). Default: minus only. */
  sign?: 'negative' | 'always';
  /** Whole units, no cents: "€1,240" for summaries. Rounds half away from zero. */
  wholeUnits?: boolean;
}

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * Formats an amount for display: `formatMoney(-320, 'EUR', 'en')` → `"−€3.20"`,
 * `formatMoney(124050, 'UAH', 'uk')` → `"1 240,50 ₴"`. Uses the typographic minus (−).
 * The currency is required on purpose: nothing can fall back to euros by accident.
 */
export function formatMoney(
  cents: Cents,
  currency: Currency,
  locale: Locale,
  options: FormatMoneyOptions = {},
): string {
  return format(cents, currency, locale, options);
}

/**
 * Formats an amount in a currency Pillowfund doesn't support, such as a USD row in a bank
 * file, only to show it: `formatUnsupportedMoney(-320, 'PLN', 'en')` → `"−zł 3.20"`.
 * Looks like `formatMoney`; a code that isn't one shows as `¤`. Never use it for money
 * Pillowfund keeps.
 */
export function formatUnsupportedMoney(
  cents: Cents,
  code: string,
  locale: Locale,
  options: FormatMoneyOptions = {},
): string {
  // `Intl` throws on a code that isn't three letters; XXX is ISO 4217's "no currency" (¤).
  return format(cents, /^[a-z]{3}$/i.test(code) ? code : 'XXX', locale, options);
}

/**
 * `Intl` gets an exact decimal string (`"-3.20"`), not `cents / 100`: dividing would make a
 * float, which loses cents on very large amounts.
 */
function format(cents: Cents, currency: string, locale: Locale, options: FormatMoneyOptions) {
  const { sign = 'negative', wholeUnits = false } = options;
  const key = `${currency}|${locale}|${sign}|${String(wholeUnits)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocales[locale], {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      // 'negative' rather than 'auto', so a rounded −0.40 shows "€0", not "−€0".
      signDisplay: sign === 'always' ? 'exceptZero' : 'negative',
      ...(wholeUnits ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    });
    formatters.set(key, formatter);
  }
  return formatter
    .formatToParts(toDecimalString(cents))
    .map((part) => (part.type === 'minusSign' ? '−' : part.value))
    .join('');
}

/** `-320` → `"-3.20"`: the exact decimal, built from the integer's digits. */
function toDecimalString(cents: Cents): `${number}` {
  const digits = String(Math.abs(cents)).padStart(3, '0');
  const sign = cents < 0 ? '-' : '';
  return `${sign}${digits.slice(0, -2)}.${digits.slice(-2)}` as `${number}`;
}

/**
 * An amount as plain text to edit in a field: no currency, no grouping, the language's
 * decimal separator. `amountInputText(125050, 'uk')` → `"1250,50"`. `parseMoney` reads it back.
 */
export function amountInputText(cents: Cents, locale: Locale): string {
  const text = toDecimalString(cents);
  return locale === 'uk' ? text.replace('.', ',') : text;
}

/**
 * Reads an amount someone typed and returns cents, or `null` if it isn't one.
 *
 * Accepts both conventions, whatever the app language, because people type both:
 * `12.50`, `12,50`, `1,240.50`, `1.240,50`, `1 240,50`, `€12`, `120 грн`, `-3.20`, `−3,20`, `+5`.
 * The last `.` or `,` is the decimal separator when one or two digits follow it. When three
 * follow and it's the only kind of separator, it groups thousands: `1,240` and `1.240` are
 * both 1240, since nobody types tenths of a cent.
 *
 * Marks of supported currencies (€, ₴, EUR, UAH, грн) are ignored: the currency comes from
 * the account the amount belongs to, not from the text. Anything else, such as `120 zł`,
 * isn't an amount we can read, so it returns `null` rather than a number in the wrong currency.
 *
 * No floats are involved: the digits are joined as text and read as an integer.
 */
export function parseMoney(input: string): Cents | null {
  let text = input.replace(/\s/g, '').replace(currencyMarkPattern(), '');

  let sign = 1;
  if (text.startsWith('-') || text.startsWith('−')) {
    sign = -1;
    text = text.slice(1);
  } else if (text.startsWith('+')) {
    text = text.slice(1);
  }

  if (!/^[\d.,]*\d[\d.,]*$/.test(text)) return null;

  const lastSeparator = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  let integerPart = text;
  let fraction = '';

  if (lastSeparator !== -1) {
    const separator = text.charAt(lastSeparator);
    const before = text.slice(0, lastSeparator);
    const after = text.slice(lastSeparator + 1);
    const onlyOneKind = !(text.includes('.') && text.includes(','));

    if (after.length <= 2 && !before.includes(separator)) {
      // Decimal separator; anything before it groups thousands.
      integerPart = before;
      fraction = after;
    } else if (after.length === 3 && onlyOneKind) {
      // Thousands separator throughout: "1,240", "1.240.000".
      integerPart = text;
    } else {
      return null;
    }
  }

  const integerDigits = ungroup(integerPart);
  if (integerDigits === null) return null;

  const cents = Number((integerDigits || '0') + fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return cents === 0 ? 0 : sign * cents;
}

let markPattern: RegExp | undefined;

/** Matches any supported currency mark, ignoring case (`eur`, `Грн`). */
function currencyMarkPattern(): RegExp {
  markPattern ??= new RegExp(
    currencyMarks()
      .map((mark) => mark.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|'),
    'giu',
  );
  return markPattern;
}

/** Removes thousands separators, checking they sit every three digits. */
function ungroup(integerPart: string): string | null {
  if (!/[.,]/.test(integerPart)) return integerPart;
  const groups = integerPart.split(/[.,]/);
  const separators = new Set(integerPart.replace(/\d/g, ''));
  const [first, ...rest] = groups as [string, ...string[]];
  const valid =
    separators.size === 1 &&
    first.length >= 1 &&
    first.length <= 3 &&
    rest.every((group) => group.length === 3);
  return valid ? groups.join('') : null;
}

/** What a money field holds: cents, or why it doesn't hold any. */
export type AmountReading =
  { kind: 'amount'; cents: Cents } | { kind: 'required' } | { kind: 'invalid' };

/** Reads a money field: an empty one is `required`, one `parseMoney` can't read is `invalid`. */
export function readAmount(text: string): AmountReading {
  if (text.trim() === '') return { kind: 'required' };
  const cents = parseMoney(text);
  return cents === null ? { kind: 'invalid' } : { kind: 'amount', cents };
}
