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
 * Gives a new vault its starting records: settings and the default categories. Does nothing
 * when settings already exist, so it's safe to call on every start, and it never brings back
 * a default category the user has deleted.
 *
 * Settings are written last: they're the "setup is done" marker, so if the app closes halfway
 * through, the next start runs setup again. Rewriting the categories is harmless then,
 * because their IDs are fixed.
 *
 * @returns whether this call set the vault up.
 */
export async function setUpVault(storage: Storage, options: SetupOptions): Promise<boolean> {
  const settings = storage.collection('settings');
  if (await settings.get(SETTINGS_ID)) return false;
  await storage.collection('categories').putMany(defaultCategories(options.locale));
  await settings.put(defaultSettings(defaultCurrency(options.preferredLanguages)));
  return true;
}
