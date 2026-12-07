import type { Category, IsoDate, Transaction } from '../model/types.ts';
import { defaultCategoryId } from '../model/defaults.ts';
import { keywordCategory, payeeKey, usableCategories } from '../transactions/quickAdd.ts';
import type { ImportDraft } from './drafts.ts';
import { mccCategory } from './merchants.ts';
import { resolvePayee } from './payees.ts';
import type { DraftTransfer } from './transfers.ts';
import { joinKey } from './values.ts';

export interface NameInput {
  categories: readonly Category[];
  /** Every transaction, across accounts: what each bank text was named, and each payee filed under, before. */
  history: readonly Transaction[];
}

/** A draft as Review shows it: with a clean payee and a category to edit. */
export interface NamedDraft extends ImportDraft {
  /** The bank text normalized; saved on the transaction (`bankText`). */
  bankText: string;
  /** The name to save; starts as resolved, the user may rename it. */
  payee: string;
  /** The name resolution gave, to tell a rename from the start. */
  resolvedPayee: string;
  categoryId: string | null;
  /** The user picked it; renames and choices on other rows leave it alone. */
  categoryChosen: boolean;
  /** The existing transaction this row looks like the other side of (see `matchTransfers`). */
  transfer?: DraftTransfer;
}

/**
 * Clean payees and guessed categories for drafts. The payee is the one last given to the same
 * bank text (see `resolvePayee`). The category comes from, in order: a known chain's default,
 * the latest category used for the same payee anywhere in the history, the card payment's
 * merchant category code, everyday words; only active categories of the right kind count.
 */
export function nameDrafts(drafts: readonly ImportDraft[], input: NameInput): NamedDraft[] {
  const names = nameHistory(input.history);
  const history = categoryHistory(input.history, input.categories);
  const usableByKind = {
    expense: usableCategories(input.categories, -1),
    income: usableCategories(input.categories, 1),
  };

  return drafts.map((draft) => {
    const resolved = resolvePayee(draft.row.text, names);
    const kind = kindOf(draft);
    const usable = usableByKind[kind];
    const key = payeeKey(resolved.payee);
    const mcc = draft.row.hints?.mcc === undefined ? undefined : mccCategory(draft.row.hints.mcc);
    const candidates = [
      resolved.categoryId,
      history.get(joinKey(kind, key))?.categoryId,
      mcc && defaultCategoryId(mcc),
    ];
    const categoryId =
      candidates.find((id) => id !== undefined && usable.has(id)) ?? keywordCategory(key, usable);
    return {
      ...draft,
      bankText: resolved.bankText,
      payee: resolved.payee,
      resolvedPayee: resolved.payee,
      categoryId,
      categoryChosen: false,
    };
  });
}

/**
 * The latest name given to each bank text: the last choice wins, in Review or in the editor.
 * Transfer sides have no payee, so they never teach one.
 */
function nameHistory(history: readonly Transaction[]): Map<string, string> {
  const latest = new Map<string, Transaction>();
  for (const transaction of history) {
    const { bankText } = transaction;
    if (bankText === undefined || transaction.transferId !== undefined) continue;
    if (transaction.payee.trim() === '') continue;
    const seen = latest.get(bankText);
    if (!seen || newer(transaction, seen)) latest.set(bankText, transaction);
  }
  return new Map([...latest].map(([bankText, transaction]) => [bankText, transaction.payee]));
}

/** Later date first, then the later one added. */
function newer(a: Transaction, b: Transaction): boolean {
  return a.date === b.date ? a.createdAt > b.createdAt : a.date > b.date;
}

function kindOf(draft: ImportDraft): Category['kind'] {
  return draft.row.amount > 0 ? 'income' : 'expense';
}

/**
 * The latest category for each payee, by kind, built once so a large file against a large
 * history stays fast. Transfers never count as spending, so they don't teach categories.
 */
function categoryHistory(history: readonly Transaction[], categories: readonly Category[]) {
  const active = new Map(
    categories.filter((category) => !category.archived).map((category) => [category.id, category]),
  );
  const latest = new Map<string, { categoryId: string; date: IsoDate }>();
  for (const transaction of history) {
    const category =
      transaction.categoryId === null ? undefined : active.get(transaction.categoryId);
    if (!category || transaction.transferId !== undefined) continue;
    const key = joinKey(category.kind, payeeKey(transaction.payee));
    const seen = latest.get(key);
    if (!seen || transaction.date >= seen.date) {
      latest.set(key, { categoryId: category.id, date: transaction.date });
    }
  }
  return latest;
}

/** Renames this row and every row with the same bank text, as the next import will. */
export function renamePayee(
  drafts: readonly NamedDraft[],
  index: number,
  payee: string,
): NamedDraft[] {
  const bankText = drafts[index]?.bankText;
  return drafts.map((draft) => (draft.bankText === bankText ? { ...draft, payee } : draft));
}

/**
 * Sets this row's category, and fills it in on same-text rows nobody chose for yet that go
 * the same way: someone you pay and get paid by needs a spending and an income category.
 */
export function chooseCategory(
  drafts: readonly NamedDraft[],
  index: number,
  categoryId: string | null,
): NamedDraft[] {
  const chosen = drafts[index];
  if (!chosen) return [...drafts];
  const sameWay = (draft: NamedDraft) => kindOf(draft) === kindOf(chosen);
  return drafts.map((draft, at) => {
    if (at === index) return { ...draft, categoryId, categoryChosen: true };
    if (draft.bankText === chosen.bankText && !draft.categoryChosen && sameWay(draft)) {
      return { ...draft, categoryId };
    }
    return draft;
  });
}
