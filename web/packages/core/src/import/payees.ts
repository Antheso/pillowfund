import { defaultCategoryId } from '../model/defaults.ts';
import { findMerchant } from './merchants.ts';

const quotes = /["'«»„“”]/g;
const separators = /[,;:]/g;
const phone = /\+?\d[\d\s()-]{7,}\d/g;
// "4169 58** **** 1234", "*1234": masked card numbers.
const cardMask = /[\d*]*\*{2,}[\d*]*|\*\d{2,4}\b/g;
// A postcode near the end (four or five digits, optionally "LT-"), with at most two words
// after it: the city. Longer numbers are terminal IDs, and the words after them stay.
const trailingPostcode = /^(\S.*?)\s+(?:lt-?)?\d{4,5}(?:\s+\p{L}+){0,2}$/iu;
const longNumber = /\d{4,}/g;
const edges = /^[\s./-]+|[\s./-]+$/g;

/**
 * Bank text without the parts that change between payments to the same place: phone numbers,
 * masked card numbers, a postcode with the city after it, and other runs of four or more
 * digits (terminal IDs). Keeps the case.
 */
export function stripNoise(text: string): string {
  const cleaned = text
    .replace(quotes, ' ')
    .replace(separators, ' ')
    .replace(phone, ' ')
    .replace(cardMask, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const withoutCity = trailingPostcode.exec(cleaned)?.[1] ?? cleaned;
  return withoutCity.replace(longNumber, ' ').replace(/\s+/g, ' ').replace(edges, '');
}

/**
 * Bank text as imported transactions store it (`bankText`): lowercase, without noise, so
 * payments to the same place match. Never change what this returns: every stored transaction
 * depends on it, and a change would make the next import forget their names.
 */
export function normalizeBankText(text: string): string {
  return stripNoise(text.toLowerCase());
}

/** Legal forms in the Baltics, Ukraine and English, dropped as whole words: "UAB Rimi". */
const legalForms = new Set([
  'uab',
  'ab',
  'mb',
  'iį',
  'vši',
  'všį',
  'vsi',
  'sia',
  'oü',
  'tov',
  'тов',
  'фоп',
  'пп',
  'llc',
  'ltd',
  'inc',
  'gmbh',
]);

/** Bank text tidied for display: noise and legal forms out, ALL CAPS in title case. */
export function cleanUpPayee(text: string): string {
  const words = stripNoise(text)
    .split(' ')
    .filter((word) => word !== '' && !legalForms.has(word.toLowerCase().replace(/\.$/, '')));
  const joined = words.join(' ');
  if (joined === '') return text.trim();
  const shouting = /\p{Lu}/u.test(joined) && !/\p{Ll}/u.test(joined);
  return shouting ? titleCase(joined) : joined;
}

function titleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(
      /(^|[\s-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase(),
    );
}

export interface ResolvedPayee {
  /** The bank text normalized (`normalizeBankText`). */
  bankText: string;
  /** The clean name: "Rimi". */
  payee: string;
  /** A known chain's category. */
  categoryId?: string;
}

/**
 * A payee name for bank text, in order: the name last given to a transaction with the same
 * bank text (`names`, keyed by it), a known chain, the text cleaned up, the raw text.
 */
export function resolvePayee(text: string, names: ReadonlyMap<string, string>): ResolvedPayee {
  const bankText = normalizeBankText(text);
  const merchant = findMerchant(bankText);
  const chainCategory = merchant && { categoryId: defaultCategoryId(merchant.category) };
  const payee = names.get(bankText) ?? merchant?.name ?? cleanUpPayee(text);
  return { bankText, payee, ...chainCategory };
}
