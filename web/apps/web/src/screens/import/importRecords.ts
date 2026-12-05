import {
  maxNoteLength,
  maxPayeeLength,
  newId,
  type ImportDraft,
  type Transaction,
} from '@pillowfund/core';

/** The transactions for the ticked drafts, all sharing one new import ID, for Undo. */
export function importRecords(drafts: readonly ImportDraft[], accountId: string): Transaction[] {
  const importId = newId();
  return drafts
    .filter((draft) => draft.include)
    .map(({ row, importHash }) => {
      const note = row.note?.trim().slice(0, maxNoteLength) ?? '';
      return {
        id: newId(),
        accountId,
        date: row.date,
        amount: row.amount,
        payee: row.text.trim().slice(0, maxPayeeLength),
        categoryId: null,
        ...(note !== '' && { note }),
        importHash,
        importId,
      };
    });
}
