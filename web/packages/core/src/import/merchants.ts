import type { CategoryKey } from '../model/defaults.ts';

export interface Merchant {
  /** The clean name: "Rimi". */
  name: string;
  /** Whole words in normalized bank text: `'rimi'`, `'bolt food'`. */
  match: readonly string[];
  category: CategoryKey;
}

/**
 * Public chains in Lithuania and Ukraine, with clean names and a default category. Only public
 * business names live here: nothing is learned from anyone's data. Order matters: specific
 * names come before shorter ones they contain ("Bolt Food" before "Bolt").
 */
export const merchants: readonly Merchant[] = [
  { name: 'Bolt Food', match: ['bolt food'], category: 'eatingOut' },
  { name: 'Uber Eats', match: ['uber eats'], category: 'eatingOut' },
  { name: 'Wolt', match: ['wolt'], category: 'eatingOut' },
  { name: 'Glovo', match: ['glovo'], category: 'eatingOut' },
  { name: "McDonald's", match: ['mcdonalds', 'mcdonald s', 'mcdonald'], category: 'eatingOut' },
  { name: 'Rimi', match: ['rimi'], category: 'groceries' },
  { name: 'Maxima', match: ['maxima'], category: 'groceries' },
  { name: 'Lidl', match: ['lidl'], category: 'groceries' },
  { name: 'Iki', match: ['iki'], category: 'groceries' },
  { name: 'Norfa', match: ['norfa'], category: 'groceries' },
  { name: 'Silpo', match: ['silpo', 'сільпо'], category: 'groceries' },
  { name: 'ATB', match: ['atb', 'атб'], category: 'groceries' },
  { name: 'Novus', match: ['novus'], category: 'groceries' },
  { name: 'Varus', match: ['varus'], category: 'groceries' },
  { name: 'Auchan', match: ['auchan', 'ашан'], category: 'groceries' },
  { name: 'Bolt', match: ['bolt', 'bolt.eu'], category: 'transport' },
  { name: 'Uber', match: ['uber'], category: 'transport' },
  { name: 'Circle K', match: ['circle k'], category: 'transport' },
  { name: 'Viada', match: ['viada'], category: 'transport' },
  { name: 'Neste', match: ['neste'], category: 'transport' },
  { name: 'WOG', match: ['wog'], category: 'transport' },
  { name: 'OKKO', match: ['okko'], category: 'transport' },
  { name: 'Ukrzaliznytsia', match: ['ukrzaliznytsia', 'укрзалізниця'], category: 'travel' },
  { name: 'Telia', match: ['telia'], category: 'homeAndBills' },
  { name: 'Kyivstar', match: ['kyivstar', 'київстар'], category: 'homeAndBills' },
  { name: 'Ignitis', match: ['ignitis'], category: 'homeAndBills' },
  { name: 'Nova Poshta', match: ['nova poshta', 'нова пошта'], category: 'shopping' },
  { name: 'Rozetka', match: ['rozetka', 'розетка'], category: 'shopping' },
  { name: 'IKEA', match: ['ikea'], category: 'shopping' },
  { name: 'Pigu.lt', match: ['pigu.lt', 'pigu'], category: 'shopping' },
  { name: 'Eurovaistinė', match: ['eurovaistine', 'eurovaistinė'], category: 'health' },
  { name: 'Camelia', match: ['camelia'], category: 'health' },
  { name: 'Benu', match: ['benu'], category: 'health' },
  { name: 'Netflix', match: ['netflix', 'netflix.com'], category: 'subscriptions' },
  { name: 'Spotify', match: ['spotify'], category: 'subscriptions' },
  { name: 'Apple', match: ['apple.com/bill'], category: 'subscriptions' },
];

/** The first merchant whose words appear, as whole words, in normalized bank text. */
export function findMerchant(normalized: string): Merchant | undefined {
  const padded = ` ${normalized} `;
  return merchants.find((merchant) => merchant.match.some((word) => padded.includes(` ${word} `)));
}

/** Merchant category codes (ISO 18245) that say clearly what a card payment was for. */
const mccCategories: Readonly<Record<CategoryKey, readonly string[]>> = {
  groceries: ['5411', '5422', '5441', '5451', '5462', '5499'],
  eatingOut: ['5812', '5813', '5814'],
  transport: ['4111', '4121', '4131', '5541', '5542', '7523'],
  homeAndBills: ['4814', '4900'],
  subscriptions: ['4899', '5815', '5817', '5818'],
  health: ['5912', '8011', '8021', '8062', '8099'],
  shopping: ['5311', '5651', '5691', '5732', '5942', '5945', '5999'],
  fun: ['7832', '7922', '7991', '7997'],
  travel: ['4411', '4511', '4722', '7011'],
  gifts: ['5992'],
  salary: [],
  otherIncome: [],
};

const byCode = new Map(
  Object.entries(mccCategories).flatMap(([key, codes]) =>
    codes.map((code) => [code, key as CategoryKey] as const),
  ),
);

/** A default category for a card payment's merchant category code. */
export function mccCategory(mcc: string): CategoryKey | undefined {
  return byCode.get(mcc);
}
