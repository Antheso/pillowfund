import { defaultCategoryId } from '../model/defaults.ts';
import type { PayeeRule } from '../model/types.ts';
import { sha256Hex } from './hash.ts';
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
 * Bank text as a payee rule matches it: lowercase, without noise. Never change what this
 * returns: rule IDs are hashes of it, so a change would orphan every saved rule.
 */
export function normalizeBankText(text: string): string {
  return stripNoise(text.toLowerCase());
}

/** A payee rule's ID, from the text it matches, so two devices save one rule and sync merges it. */
export async function payeeRuleId(match: string): Promise<string> {
  return `payee:${(await sha256Hex(match)).slice(0, 32)}`;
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
  /** The bank text normalized: what a payee rule matches. */
  match: string;
  /** The clean name: "Rimi". */
  payee: string;
  /** The rule's or the chain's category, when either has one. */
  categoryId?: string;
}

/**
 * A payee name for bank text, in order: the user's rule for the normalized text, a known
 * chain, the text cleaned up, the raw text. `rules` is keyed by `match`.
 */
export function resolvePayee(text: string, rules: ReadonlyMap<string, PayeeRule>): ResolvedPayee {
  const match = normalizeBankText(text);
  const rule = rules.get(match);
  if (rule) {
    return { match, payee: rule.payee, ...(rule.categoryId && { categoryId: rule.categoryId }) };
  }
  const merchant = findMerchant(match);
  if (merchant) {
    return { match, payee: merchant.name, categoryId: defaultCategoryId(merchant.category) };
  }
  return { match, payee: cleanUpPayee(text) };
}
