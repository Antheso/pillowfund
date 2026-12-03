import { intlLocales, locales } from '../i18n/locale.ts';

/**
 * Supported currencies. Each has two decimal places, so amounts are always in hundredths.
 * Adding one with two decimals: add its code here and its entry in `typedAbbreviations`;
 * `Intl` provides formatting, symbols and names, and the tests loop over this list.
 */
export const currencies = ['EUR', 'UAH'] as const;

export type Currency = (typeof currencies)[number];

/**
 * How people write a currency when typing that `Intl` doesn't know (it has `₴` and `UAH`,
 * but not the everyday `грн`). Keyed by `Currency`, so a new currency without an entry
 * is a type error rather than an amount that quietly fails to parse.
 */
const typedAbbreviations: Record<Currency, readonly string[]> = {
  EUR: [],
  UAH: ['грн'],
};

/**
 * A first guess for the main currency, from the user's preferred languages (most preferred
 * first, `navigator.languages` in a browser): UAH if any of them names Ukraine as the region,
 * else EUR. Goes by region, not language: a Ukrainian in Vilnius has `uk` but spends euros.
 */
export function defaultCurrency(preferred: readonly string[]): Currency {
  const namesUkraine = preferred.some((tag) =>
    tag
      .split('-')
      .slice(1)
      .some((subtag) => subtag.toUpperCase() === 'UA'),
  );
  return namesUkraine ? 'UAH' : 'EUR';
}

let marks: readonly string[] | undefined;

/**
 * Every way a supported currency can be written next to an amount: ISO codes, the symbols
 * `Intl` uses in each app language, and typed abbreviations. Built once, on first use.
 *
 * Longest first, because a regex alternation takes the first alternative that matches: with
 * USD added, `$` listed before `US$` would remove only the `$` from "US$5" and leave "US".
 */
export function currencyMarks(): readonly string[] {
  marks ??= [...new Set(currencies.flatMap(marksFor))].sort((a, b) => b.length - a.length);
  return marks;
}

function marksFor(currency: Currency): string[] {
  const found = [currency, ...typedAbbreviations[currency]];
  for (const locale of locales) {
    for (const currencyDisplay of ['narrowSymbol', 'symbol'] as const) {
      const symbol = new Intl.NumberFormat(intlLocales[locale], {
        style: 'currency',
        currency,
        currencyDisplay,
      })
        .formatToParts(1)
        .find((part) => part.type === 'currency')?.value;
      if (symbol) found.push(symbol);
    }
  }
  return found;
}
