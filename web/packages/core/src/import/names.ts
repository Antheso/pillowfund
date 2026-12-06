import type { Category, IsoDate, PayeeRule, Transaction } from '../model/types.ts';
import { defaultCategoryId } from '../model/defaults.ts';
import { keywordCategory, payeeKey, usableCategories } from '../transactions/quickAdd.ts';
import type { ImportDraft } from './drafts.ts';
import { mccCategory } from './merchants.ts';
import { payeeRuleId, resolvePayee } from './payees.ts';
import type { DraftTransfer } from './transfers.ts';
import { joinKey } from './values.ts';

export interface NameInput {
  rules: readonly PayeeRule[];
  categories: readonly Category[];
  /** Every transaction, across accounts: what each payee was filed under before. */
  history: readonly Transaction[];
}

/** A draft as Review shows it: with a clean payee and a category to edit. */
export interface NamedDraft extends ImportDraft {
  /** The bank text normalized: what a payee rule matches. */
  match: string;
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
 * Clean payees and guessed categories for drafts. The category comes from, in order: the
 * user's rule or the chain's default, the latest category used for the same payee anywhere
 * in the history, the card payment's merchant category code, everyday words; only active
 * categories of the right kind count.
 */
export function nameDrafts(drafts: readonly ImportDraft[], input: NameInput): NamedDraft[] {
  const rules = new Map(input.rules.map((rule) => [rule.match, rule]));
  const history = categoryHistory(input.history, input.categories);
  const usableByKind = {
    expense: usableCategories(input.categories, -1),
    income: usableCategories(input.categories, 1),
  };

  return drafts.map((draft) => {
    const resolved = resolvePayee(draft.row.text, rules);
    const kind: Category['kind'] = draft.row.amount > 0 ? 'income' : 'expense';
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
      match: resolved.match,
      payee: resolved.payee,
      resolvedPayee: resolved.payee,
      categoryId,
      categoryChosen: false,
    };
  });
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

/** Renames this row and every row with the same bank text, as the rule will next time. */
export function renamePayee(
  drafts: readonly NamedDraft[],
  index: number,
  payee: string,
): NamedDraft[] {
  const match = drafts[index]?.match;
  return drafts.map((draft) => (draft.match === match ? { ...draft, payee } : draft));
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
  const sameWay = (draft: NamedDraft) => draft.row.amount > 0 === chosen.row.amount > 0;
  return drafts.map((draft, at) => {
    if (at === index) return { ...draft, categoryId, categoryChosen: true };
    if (draft.match === chosen.match && !draft.categoryChosen && sameWay(draft)) {
      return { ...draft, categoryId };
    }
    return draft;
  });
}

/**
 * The rules an import saves: one per bank text that was renamed, or whose category was changed
 * from the one its rule or chain gave (that category comes before history, so it would win
 * again next time). Each carries a category chosen on one of its rows, else the existing
 * rule's. Cleared names count as unchanged.
 */
export async function payeeRulesFrom(
  drafts: readonly NamedDraft[],
  existing: readonly PayeeRule[],
): Promise<PayeeRule[]> {
  const rules = new Map(existing.map((rule) => [rule.match, rule]));
  const chosen = new Map<string, string>();
  for (const draft of drafts) {
    if (draft.categoryChosen && draft.categoryId !== null && !chosen.has(draft.match)) {
      chosen.set(draft.match, draft.categoryId);
    }
  }
  const changed = new Map<string, { payee: string; categoryId?: string }>();
  for (const draft of drafts) {
    if (changed.has(draft.match)) continue;
    const payee = draft.payee.trim();
    const renamed = payee !== '' && payee !== draft.resolvedPayee;
    const chosenId = chosen.get(draft.match);
    const suggestedId =
      chosenId === undefined ? undefined : resolvePayee(draft.row.text, rules).categoryId;
    const recategorized = suggestedId !== undefined && chosenId !== suggestedId;
    if (!renamed && !recategorized) continue;
    const categoryId = chosenId ?? rules.get(draft.match)?.categoryId;
    changed.set(draft.match, {
      payee: renamed ? payee : draft.resolvedPayee,
      ...(categoryId && { categoryId }),
    });
  }
  return Promise.all(
    [...changed].map(async ([match, rule]) => ({ id: await payeeRuleId(match), match, ...rule })),
  );
}
