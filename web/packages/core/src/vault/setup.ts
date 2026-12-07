import { defaultCategories } from '../model/defaults.ts';
import { defaultSettings, SETTINGS_ID } from '../model/types.ts';
import { defaultCurrency } from '../money/currency.ts';
import type { Locale } from '../i18n/locale.ts';
import type { Storage } from '../storage/storage.ts';

export interface SetupOptions {
  /** The app language now: default categories are named in it. */
  locale: Locale;
  /** The user's preferred languages, to guess the main currency (`navigator.languages`). */
  preferredLanguages: readonly string[];
}

/**
 * Gives a new vault its starting records, settings and the default categories, in one write.
 * Settings mark a vault as set up: when they exist this does nothing, so it's safe to call on
 * every start, and it never brings back a default category the user has deleted.
 *
 * @returns whether this call set the vault up.
 */
export async function setUpVault(storage: Storage, options: SetupOptions): Promise<boolean> {
  if (await storage.collection('settings').get(SETTINGS_ID)) return false;
  await storage.write({
    save: {
      settings: [defaultSettings(defaultCurrency(options.preferredLanguages))],
      categories: defaultCategories(options.locale),
    },
  });
  return true;
}
