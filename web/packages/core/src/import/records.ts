import { newId } from '../model/ids.ts';
import type { Transaction } from '../model/types.ts';
import { linkSides } from './transfers.ts';
import { fieldsFrom, maxNoteLength, maxPayeeLength } from '../transactions/transactions.ts';
import type { NamedDraft } from './names.ts';

/**
 * The transactions importing the ticked drafts saves: the new ones, and the existing sides
 * they link to. The new ones all share one new import ID, which marks what came in together.
 * A ticked transfer link turns the row and the existing transaction into the two sides of a
 * transfer; if that transaction has changed since Review (deleted, or linked elsewhere), the
 * row imports as a plain transaction instead.
 *
 * Rows are stamped 1 ms apart in time order, so within a day the latest row lists first.
 * Banks write files either way round (Revolut oldest first, Monobank newest first); the first
 * and last dates tell which.
 */
export function importedTransactions(
  drafts: readonly NamedDraft[],
  accountId: string,
  transactions: readonly Transaction[],
): Transaction[] {
  const importId = newId();
  const count = drafts.filter((draft) => draft.include).length;
  const fileNewestFirst = (drafts[0]?.row.date ?? '') > (drafts.at(-1)?.row.date ?? '');
  const start = Date.now();
  let position = 0;
  const nextStamp = () => {
    const step = fileNewestFirst ? count - 1 - position : position;
    position += 1;
    return new Date(start + step).toISOString();
  };
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  const save: Transaction[] = [];
  for (const draft of drafts) {
    if (!draft.include) continue;
    const { row, importHash, bankText, payee, resolvedPayee, categoryId } = draft;
    // The same fields as one added by hand, with bank text cut to the same limits: there's
    // no one to ask about a long line in a file.
    const record: Transaction = {
      id: newId(),
      createdAt: nextStamp(),
      ...fieldsFrom({
        accountId,
        date: row.date,
        amount: row.amount,
        // A name cleared in Review falls back to the one Pillowfund found.
        payee: (payee.trim() || resolvedPayee).slice(0, maxPayeeLength),
        categoryId,
        note: row.note?.trim().slice(0, maxNoteLength),
      }),
      importHash,
      importId,
      bankText,
    };
    const other = draft.transfer?.link ? byId.get(draft.transfer.transactionId) : undefined;
    if (other && other.transferId === undefined) {
      save.push(...linkSides(record, other));
    } else {
      save.push(record);
    }
  }
  return save;
}
