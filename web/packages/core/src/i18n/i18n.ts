import i18next, { type i18n as I18n } from 'i18next';
import { locales, type Locale } from './locale.ts';
import type { en } from './locales/en.ts';
import { messages } from './messages.ts';

export { messages };

// Types `t()` against the English messages: a mistyped key or a missing
// {{placeholder}} value is a compile error in every app that uses core.
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}

export type { I18n };

/**
 * A ready-to-use i18next instance. Strings are bundled, so it initializes synchronously
 * and `t()` works on the very next line. Apps wrap it for their UI (react-i18next on web).
 */
export function createI18n(locale: Locale): I18n {
  const instance = i18next.createInstance();
  void instance.init({
    lng: locale,
    fallbackLng: 'en',
    supportedLngs: locales,
    resources: {
      en: { translation: messages.en },
      uk: { translation: messages.uk },
    },
    initAsync: false,
    // React (and React Native) escape output themselves; escaping here would double it.
    interpolation: { escapeValue: false },
  });
  return instance;
}
