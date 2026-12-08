import { en } from './locales/en.ts';
import { uk } from './locales/uk.ts';

/**
 * Every UI string, by locale. Kept apart from i18next (`i18n.ts`) so code that only needs a
 * few names, like the default categories in the import worker, doesn't bundle i18next.
 */
export const messages = { en, uk } as const;
