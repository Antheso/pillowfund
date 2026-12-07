import type { Category, Transaction } from '../model/types.ts';
import { categoryGuesser } from '../transactions/guess.ts';
import { newestFirst } from '../transactions/list.ts';
import type { ImportDraft } from './drafts.ts';
import { resolvePayee } from './payees.ts';
import type { DraftTransfer } from './transfers.ts';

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
 * bank text (see `resolvePayee`); the category is guessed from it as anywhere else in the app
 * (see `categoryGuesser`), with the card payment's merchant category code when there is one.
 */
export function nameDrafts(drafts: readonly ImportDraft[], input: NameInput): NamedDraft[] {
  const names = nameHistory(input.history);
  const guess = categoryGuesser(input.history, input.categories);

  return drafts.map((draft) => {
    const { bankText, payee } = resolvePayee(draft.row.text, names);
    const mcc = draft.row.hints?.mcc;
    const categoryId = guess({ payee, kind: kindOf(draft), ...(mcc === undefined ? {} : { mcc }) });
    return {
      ...draft,
      bankText,
      payee,
      resolvedPayee: payee,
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
    if (!seen || newestFirst(transaction, seen) < 0) latest.set(bankText, transaction);
  }
  return new Map([...latest].map(([bankText, transaction]) => [bankText, transaction.payee]));
}

function kindOf(draft: ImportDraft): Category['kind'] {
  return draft.row.amount > 0 ? 'income' : 'expense';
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
