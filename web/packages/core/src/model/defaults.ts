import { messages } from '../i18n/messages.ts';
import type { Locale } from '../i18n/locale.ts';
import type { Category } from './types.ts';

type GroupKey = keyof (typeof messages)['en']['defaults']['groups'];
export type CategoryKey = keyof (typeof messages)['en']['defaults']['categories'];

/**
 * The starting categories. IDs are fixed (`default:<key>`), so two devices that each set up
 * offline create the same records and sync merges them instead of duplicating. Never change
 * an ID here: it would orphan every transaction filed under the old one.
 */
const defaults: readonly { key: CategoryKey; group: GroupKey; kind: Category['kind'] }[] = [
  { key: 'groceries', group: 'food', kind: 'expense' },
  { key: 'eatingOut', group: 'food', kind: 'expense' },
  { key: 'homeAndBills', group: 'home', kind: 'expense' },
  { key: 'transport', group: 'gettingAround', kind: 'expense' },
  { key: 'health', group: 'health', kind: 'expense' },
  { key: 'shopping', group: 'lifestyle', kind: 'expense' },
  { key: 'fun', group: 'lifestyle', kind: 'expense' },
  { key: 'subscriptions', group: 'lifestyle', kind: 'expense' },
  { key: 'travel', group: 'lifestyle', kind: 'expense' },
  { key: 'gifts', group: 'lifestyle', kind: 'expense' },
  { key: 'salary', group: 'income', kind: 'income' },
  { key: 'otherIncome', group: 'income', kind: 'income' },
];

/** The fixed ID of a default category, e.g. `defaultCategoryId('groceries')`. */
export function defaultCategoryId(key: CategoryKey): string {
  return `default:${key}`;
}

/**
 * The default categories, named in `locale`. Names are data from here on, which the user can
 * rename; they don't follow later language switches.
 */
export function defaultCategories(locale: Locale): Category[] {
  const strings = messages[locale].defaults;
  return defaults.map(({ key, group, kind }) => ({
    id: defaultCategoryId(key),
    name: strings.categories[key],
    group: strings.groups[group],
    kind,
    archived: false,
  }));
}
