import { findMerchant, mccCategory } from '../import/merchants.ts';
import { normalizeBankText } from '../import/payees.ts';
import { joinKey } from '../import/values.ts';
import { defaultCategoryId } from '../model/defaults.ts';
import type { Category, Transaction } from '../model/types.ts';
import { categoryKeywords } from './keywords.ts';
import { newestFirst } from './list.ts';
import { payeeKey } from './quickAdd.ts';

export interface GuessQuery {
  payee: string;
  /** Income looks among income categories, spending among the rest. */
  kind: Category['kind'];
  /** The card payment's merchant category code, when a bank file has one. */
  mcc?: string;
}

/** A likely category ID for a new transaction, or `null` when nothing fits. */
export type CategoryGuesser = (query: GuessQuery) => string | null;

/**
 * Guesses categories the same way for quick add, the editor and import. In order:
 *
 * 1. What you filed that payee under last time, wherever you did it: your last choice wins.
 * 2. A known chain's default category (see `merchants`).
 * 3. The card payment's merchant category code.
 * 4. A category named in the text: `40 groceries` → Groceries, your own categories included.
 * 5. Everyday words for the default categories: `coffee`, `таксі` (see `categoryKeywords`).
 *
 * Only active categories of the right kind count, so a guess is never archived and income
 * never lands in a spending category. Build it once per change to the data: it reads the
 * whole history up front so each guess is quick.
 */
export function categoryGuesser(
  history: readonly Transaction[],
  categories: readonly Category[],
): CategoryGuesser {
  const usableByKind = {
    expense: usable(categories, 'expense'),
    income: usable(categories, 'income'),
  };
  const lastFiled = lastFiledUnder(history, categories);

  return ({ payee, kind, mcc }) => {
    const key = payeeKey(payee);
    const choices = usableByKind[kind];
    if (key === '' || choices.size === 0) return null;
    const chain = findMerchant(normalizeBankText(payee));
    const code = mcc === undefined ? undefined : mccCategory(mcc);
    const candidates = [
      lastFiled.get(joinKey(kind, key)),
      chain && defaultCategoryId(chain.category),
      code && defaultCategoryId(code),
      namedCategory(key, choices),
      keywordCategory(key, choices),
    ];
    return candidates.find((id) => id !== undefined && choices.has(id)) ?? null;
  };
}

function usable(categories: readonly Category[], kind: Category['kind']): Map<string, Category> {
  return new Map(
    categories
      .filter((category) => !category.archived && category.kind === kind)
      .map((category) => [category.id, category]),
  );
}

/**
 * The latest category for each payee, by the category's kind. Transfers never count as
 * spending, so they don't teach categories; an archived category teaches nothing.
 */
function lastFiledUnder(history: readonly Transaction[], categories: readonly Category[]) {
  const active = new Map(
    categories.filter((category) => !category.archived).map((category) => [category.id, category]),
  );
  const latest = new Map<string, { transaction: Transaction; categoryId: string }>();
  for (const transaction of history) {
    const category =
      transaction.categoryId === null ? undefined : active.get(transaction.categoryId);
    if (!category || transaction.transferId !== undefined) continue;
    const key = joinKey(category.kind, payeeKey(transaction.payee));
    const seen = latest.get(key);
    if (!seen || newestFirst(transaction, seen.transaction) < 0) {
      latest.set(key, { transaction, categoryId: category.id });
    }
  }
  return new Map([...latest].map(([key, { categoryId }]) => [key, categoryId]));
}

function namedCategory(key: string, choices: ReadonlyMap<string, Category>): string | undefined {
  const padded = ` ${key} `;
  for (const category of choices.values()) {
    if (padded.includes(` ${payeeKey(category.name)} `)) return category.id;
  }
  return undefined;
}

/** A default category whose everyday words start a word of the payee. */
function keywordCategory(key: string, choices: ReadonlyMap<string, Category>): string | undefined {
  const words = key.split(' ');
  for (const [name, stems] of Object.entries(categoryKeywords)) {
    const id = defaultCategoryId(name as keyof typeof categoryKeywords);
    if (choices.has(id) && words.some((word) => stems.some((stem) => word.startsWith(stem)))) {
      return id;
    }
  }
  return undefined;
}
