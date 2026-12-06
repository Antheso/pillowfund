import { createI18n, detectLocale, locales, type Locale } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { readPreference, savePreference } from './devicePreferences';

// The chosen language is a device preference, not budget data: it's needed before unlock
// (the unlock screen must speak the user's language), so it lives in plain localStorage.
const storageKey = 'pillowfund.language';

function isLocale(value: string | null): value is Locale {
  return value !== null && (locales as readonly string[]).includes(value);
}

function initialLocale(): Locale {
  const saved = readPreference(storageKey);
  return isLocale(saved) ? saved : detectLocale(navigator.languages);
}

/** The app's single i18next instance. */
export const i18n = createI18n(initialLocale());
document.documentElement.lang = i18n.language;

export function setLocale(locale: Locale): void {
  savePreference(storageKey, locale);
  document.documentElement.lang = locale;
  void i18n.changeLanguage(locale);
}

/** The current language, outside React. */
export function currentLocale(): Locale {
  return isLocale(i18n.language) ? i18n.language : 'en';
}

/** The current language; components re-render when it changes. */
export function useLocale(): Locale {
  const { i18n: instance } = useTranslation();
  return isLocale(instance.language) ? instance.language : 'en';
}
