/** Supported currencies. Each has two decimal places, so amounts are always in hundredths. */
export const currencies = ['EUR', 'UAH'] as const;

export type Currency = (typeof currencies)[number];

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
