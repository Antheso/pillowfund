import { draftImport, type DraftInput } from './drafts.ts';
import { nameDrafts, type NameInput, type NamedDraft } from './names.ts';
import { matchTransfers, type TransferMatchInput } from './transfers.ts';

/** Where transfers are looked for; the transactions themselves are `names.history`. */
export type TransferLookup = Omit<TransferMatchInput, 'transactions'>;

/**
 * The rows of a read file as drafts for Review, in one call: duplicates and rows that can't
 * go in marked, payees named and categories guessed, and transfers matched to other accounts.
 */
export async function prepareImport(
  input: DraftInput,
  names: NameInput,
  transfers: TransferLookup,
): Promise<NamedDraft[]> {
  const named = nameDrafts(await draftImport(input), names);
  return matchTransfers(named, { ...transfers, transactions: names.history });
}
