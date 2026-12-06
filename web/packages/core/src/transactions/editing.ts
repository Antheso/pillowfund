import type { Account, IsoDate, Transaction } from '../model/types.ts';
import type { Cents } from '../money/money.ts';
import type { StorageChanges } from '../storage/storage.ts';
import { editTransaction, newTransaction, type TransactionInput } from './transactions.ts';
import {
  leaveTransfer,
  transferRecords,
  transferSides,
  type TransferChanges,
  type TransferInput,
} from './transfers.ts';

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
    toAccountId: sides?.to?.accountId ?? suggestedToAccount(accountId, context.accounts),
    received: sides?.to && acrossCurrencies(sides, context.accounts) ? sides.to.amount : null,
    date: original?.date ?? defaults.date,
    note: original?.note ?? '',
  };
}

/**
 * The editor's fields that change meaning with its direction: the account (From as a
 * transfer), To, the amount (sent, as a transfer) and Received. Amounts are whatever the form
 * holds; they are only moved around.
 */
export interface EditorFields<Amount> {
  accountId: string;
  toAccountId: string;
  amount: Amount;
  received: Amount;
}

/**
 * The fields after switching the editor from `from` to `next`, so a saved record stays in
 * its own account with its own amount: money in sits in To as a transfer, and a transfer side
 * that becomes plain keeps its side's account, and its amount when the currencies differ. A
 * new record's account stays in From.
 */
export function switchDirection<Amount>(
  original: Transaction | null,
  from: EditDirection,
  next: EditDirection,
  fields: EditorFields<Amount>,
  accounts: readonly Account[],
): EditorFields<Amount> {
  const wasTransfer = from === 'transfer';
  if (wasTransfer === (next === 'transfer')) return fields;
  const receiving = original !== null && original.amount > 0;
  if (!receiving) {
    return wasTransfer ? fields : { ...fields, toAccountId: toAccountFor(fields, accounts) };
  }
  const [own, other] = wasTransfer
    ? [fields.toAccountId, fields.accountId]
    : [fields.accountId, toAccountFor(fields, accounts)];
  const currencyOf = (id: string) => accounts.find((account) => account.id === id)?.currency;
  const amounts =
    currencyOf(own) === currencyOf(other)
      ? { amount: fields.amount, received: fields.received }
      : { amount: fields.received, received: fields.amount };
  const sides = wasTransfer
    ? { accountId: own, toAccountId: other }
    : { accountId: other, toAccountId: own };
  return { ...sides, ...amounts };
}

/** The form's To, or a suggested one when To is the From account. */
function toAccountFor(
  fields: Pick<EditorFields<unknown>, 'accountId' | 'toAccountId'>,
  accounts: readonly Account[],
): string {
  return fields.toAccountId !== fields.accountId
    ? fields.toAccountId
    : suggestedToAccount(fields.accountId, accounts);
}

/** An account other than `accountId` to transfer to, in its currency if there is one. */
function suggestedToAccount(accountId: string, accounts: readonly Account[]): string {
  const currency = accounts.find((account) => account.id === accountId)?.currency;
  const others = accounts.filter((account) => account.id !== accountId);
  return (others.find((other) => other.currency === currency) ?? others[0])?.id ?? '';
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
      ? keepOwnFields(transferRecords(save.input, context.accounts, existing), existing, {
          date: original !== null && save.input.date === original.date,
          note: original !== null && (save.input.note?.trim() ?? '') === (original.note ?? ''),
        })
      : original?.transferId !== undefined
        ? leaveTransfer(original, existing, save.input, context.accounts)
        : {
            save: [original ? editTransaction(original, save.input) : newTransaction(save.input)],
            remove: [],
          };
  return { save: { transactions: changes.save }, remove: { transactions: changes.remove } };
}

/**
 * Banks post a transfer's sides up to days apart, each with its own note: a side keeps its own
 * date and note unless the editor changed them.
 */
function keepOwnFields(
  changes: TransferChanges,
  existing: readonly Transaction[],
  unchanged: { date: boolean; note: boolean },
): TransferChanges {
  const save = changes.save.map((side) => {
    const old = existing.find((record) => record.id === side.id);
    if (!old) return side;
    const kept: Transaction = { ...side, ...(unchanged.date && { date: old.date }) };
    if (unchanged.note) {
      delete kept.note;
      if (old.note !== undefined) kept.note = old.note;
    }
    return kept;
  });
  return { ...changes, save };
}

function acrossCurrencies(
  sides: { from: Transaction | undefined; to: Transaction | undefined },
  accounts: readonly Account[],
): boolean {
  const currencyOf = (side: Transaction | undefined) =>
    accounts.find((account) => account.id === side?.accountId)?.currency;
  return currencyOf(sides.from) !== currencyOf(sides.to);
}
