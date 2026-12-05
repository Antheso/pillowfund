import {
  maxNoteLength,
  maxPayeeLength,
  newId,
  type NamedDraft,
  type Transaction,
} from '@pillowfund/core';

/** The transactions for the ticked drafts, all sharing one new import ID, for Undo. */
export function importRecords(drafts: readonly NamedDraft[], accountId: string): Transaction[] {
  const importId = newId();
  return drafts
    .filter((draft) => draft.include)
    .map(({ row, importHash, payee, resolvedPayee, categoryId }) => {
      const note = row.note?.trim().slice(0, maxNoteLength) ?? '';
      return {
        id: newId(),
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
    });
}
