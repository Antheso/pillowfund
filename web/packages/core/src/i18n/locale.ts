/** The app's languages: English and Ukrainian, from day one. */
export const locales = ['en', 'uk'] as const;

export type Locale = (typeof locales)[number];

/**
 * The locale `Intl` formats with. English uses Ireland's conventions: euro-zone English,
 * with day-month dates rather than the US month-day order.
 */
export const intlLocales: Record<Locale, string> = {
  en: 'en-IE',
  uk: 'uk-UA',
};

/**
 * Picks the app language from the user's preferred languages, most preferred first
 * (`navigator.languages` in a browser): the first one we support, else English.
 */
export function detectLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const language = tag.toLowerCase().split('-')[0];
    const match = locales.find((locale) => locale === language);
    if (match) return match;
  }
  return 'en';
}
