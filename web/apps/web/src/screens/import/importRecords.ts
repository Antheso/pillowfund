import {
  linkSides,
  maxNoteLength,
  maxPayeeLength,
  newId,
  type NamedDraft,
  type Transaction,
} from '@pillowfund/core';

export interface ImportChanges {
  /** Everything to save: the new transactions and the existing sides they link to. */
  save: Transaction[];
  /** The new transactions' IDs, which Undo removes. */
  added: string[];
  /** The existing sides as they were, which Undo puts back. */
  before: Transaction[];
}

/**
 * What importing the ticked drafts changes. They all share one new import ID, for Undo. A
 * ticked transfer link turns the row and the existing transaction into the two sides of a
 * transfer; if that transaction has changed since Review (deleted, or linked elsewhere), the
 * row imports as a plain transaction instead.
 *
 * Rows are stamped 1 ms apart in time order, so within a day the latest row lists first.
 * Banks write files either way round (Revolut oldest first, Monobank newest first); the first
 * and last dates tell which.
 */
export function importChanges(
  drafts: readonly NamedDraft[],
  accountId: string,
  transactions: readonly Transaction[],
): ImportChanges {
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
  const changes: ImportChanges = { save: [], added: [], before: [] };
  for (const draft of drafts) {
    if (!draft.include) continue;
    const { row, importHash, payee, resolvedPayee, categoryId } = draft;
    const note = row.note?.trim().slice(0, maxNoteLength) ?? '';
    const record: Transaction = {
      id: newId(),
      createdAt: nextStamp(),
      accountId,
      date: row.date,
      amount: row.amount,
      // A name cleared in Review falls back to the one Pillowfund found.
      payee: (payee.trim() || resolvedPayee).slice(0, maxPayeeLength),
      categoryId,
      ...(note !== '' && { note }),
      importHash,
      importId,
    };
    changes.added.push(record.id);
    const other = draft.transfer?.link ? byId.get(draft.transfer.transactionId) : undefined;
    if (other && other.transferId === undefined) {
      changes.save.push(...linkSides(record, other));
      changes.before.push(other);
    } else {
      changes.save.push(record);
    }
  }
  return changes;
}
