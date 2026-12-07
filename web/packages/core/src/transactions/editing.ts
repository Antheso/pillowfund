import type { Account, IsoDate, Transaction } from '../model/types.ts';
import type { Cents } from '../money/money.ts';
import type { StorageChanges } from '../storage/storage.ts';
import { editTransaction, newTransaction, type TransactionInput } from './transactions.ts';
import { leaveTransfer, transferRecords, transferSides, type TransferInput } from './transfers.ts';

export type EditDirection = 'out' | 'in' | 'transfer';

/** What the transaction editor works with besides the transaction itself. */
export interface EditorContext {
  transactions: readonly Transaction[];
  /** The accounts the editor offers. */
  accounts: readonly Account[];
}

/** Where and when a new transaction goes. */
export interface NewTransactionDefaults {
  /** Only asked for a new transaction: picking one looks through every transaction. */
  accountId: () => string;
  date: IsoDate;
}

/** What the editor's form starts with. Amounts are positive cents, formatted by the form. */
export interface EditorStart {
  direction: EditDirection;
  amount: Cents | null;
  payee: string;
  /** `undefined`: not chosen yet, so a new transaction gets a guess from its payee. */
  categoryId: string | null | undefined;
  accountId: string;
  toAccountId: string;
  received: Cents | null;
  date: IsoDate;
  note: string;
}

/** What a save asks for: a plain transaction or a transfer, already checked for problems. */
export type EditorSave =
  { kind: 'transaction'; input: TransactionInput } | { kind: 'transfer'; input: TransferInput };

/** The records an edit touches: both sides of a transfer, the transaction, or none if new. */
export function editedRecords(
  original: Transaction | null,
  transactions: readonly Transaction[],
): Transaction[] {
  if (!original) return [];
  if (original.transferId === undefined) return [original];
  const { from, to } = transferSides(original, transactions);
  return [from, to].filter((side) => side !== undefined);
}

export function editorStart(
  original: Transaction | null,
  context: EditorContext,
  defaults: NewTransactionDefaults,
): EditorStart {
  const sides =
    original?.transferId !== undefined ? transferSides(original, context.transactions) : null;
  const accountId = sides?.from?.accountId ?? original?.accountId ?? defaults.accountId();
  const amount = sides?.from?.amount ?? original?.amount;
  return {
    direction: sides ? 'transfer' : original && original.amount > 0 ? 'in' : 'out',
    amount: amount === undefined ? null : Math.abs(amount),
    payee: sides ? '' : (original?.payee ?? ''),
    categoryId: original ? original.categoryId : undefined,
    accountId,
    toAccountId:
      sides?.to?.accountId ?? context.accounts.find((other) => other.id !== accountId)?.id ?? '',
    received: sides?.to ? sides.to.amount : null,
    date: original?.date ?? defaults.date,
    note: original?.note ?? '',
  };
}

/** The saves and deletes that apply the editor's form to `original` (or add a new record). */
export function editorChanges(
  original: Transaction | null,
  context: EditorContext,
  save: EditorSave,
): StorageChanges {
  const existing = editedRecords(original, context.transactions);
  const changes =
    save.kind === 'transfer'
      ? transferRecords(save.input, context.accounts, existing)
      : original?.transferId !== undefined
        ? leaveTransfer(original, existing, save.input)
        : {
            save: [original ? editTransaction(original, save.input) : newTransaction(save.input)],
            remove: [],
          };
  return { save: { transactions: changes.save }, remove: { transactions: changes.remove } };
}
