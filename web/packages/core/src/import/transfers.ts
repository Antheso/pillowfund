import { daysBetween } from '../model/dates.ts';
import { newId } from '../model/ids.ts';
import type { Account, IsoDate, Transaction } from '../model/types.ts';
import type { Cents } from '../money/money.ts';
import type { NamedDraft } from './names.ts';

/** The existing transaction a draft looks like the other side of. */
export interface DraftTransfer {
  transactionId: string;
  accountId: string;
  /** Linked on import. Same-currency matches start linked; matches across currencies don't. */
  link: boolean;
}

export interface TransferMatchInput {
  /** The account the file goes into. */
  accountId: string;
  accounts: readonly Account[];
  /** Every transaction. */
  transactions: readonly Transaction[];
}

/** Banks can post the two sides of a transfer a few days apart. */
const maxDays = 3;

/**
 * Marks drafts that look like the other side of a transaction in another account. Same
 * currency: the opposite amount within three days, the closest date winning, linked by
 * default. Across currencies, where the amounts differ: only when the bank says it's a
 * transfer and exactly one opposite-sign transaction is on the same day, suggested unlinked.
 * A tie or anything ambiguous stays unlinked: a wrong link is worse than a missing one. Each
 * existing transaction is used once, in file order.
 */
export function matchTransfers(
  drafts: readonly NamedDraft[],
  input: TransferMatchInput,
): NamedDraft[] {
  const accounts = new Map(input.accounts.map((account) => [account.id, account]));
  const target = accounts.get(input.accountId);
  if (!target) return [...drafts];
  // Indexed once, so 20,000 rows against 20,000 transactions stay fast.
  const byAmount = new Map<Cents, Transaction[]>();
  const byDate = new Map<IsoDate, Transaction[]>();
  for (const transaction of input.transactions) {
    const account = accounts.get(transaction.accountId);
    if (!account || account.archived || account.id === target.id) continue;
    if (transaction.transferId !== undefined) continue;
    if (account.currency === target.currency) push(byAmount, transaction.amount, transaction);
    else push(byDate, transaction.date, transaction);
  }
  const taken = new Set<string>();

  return drafts.map((draft) => {
    if (draft.reason !== undefined) return draft;
    const { amount, date, hints } = draft.row;
    const near = (byAmount.get(-amount) ?? [])
      .filter((candidate) => !taken.has(candidate.id))
      .map((candidate) => ({ candidate, days: daysBetween(candidate.date, date) }))
      .filter(({ days }) => days <= maxDays)
      .sort((a, b) => a.days - b.days);
    const [best, second] = near;
    if (best && best.days !== second?.days) {
      taken.add(best.candidate.id);
      return { ...draft, transfer: side(best.candidate, true) };
    }
    if (!hints?.transfer) return draft;
    const across = (byDate.get(date) ?? []).filter(
      (candidate) => !taken.has(candidate.id) && Math.sign(candidate.amount) === -Math.sign(amount),
    );
    const [only] = across;
    if (across.length !== 1 || !only) return draft;
    taken.add(only.id);
    return { ...draft, transfer: side(only, false) };
  });
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const side = (transaction: Transaction, link: boolean): DraftTransfer => ({
  transactionId: transaction.id,
  accountId: transaction.accountId,
  link,
});

/** Ticks or unticks one draft's transfer link. */
export function linkTransfer(
  drafts: readonly NamedDraft[],
  index: number,
  link: boolean,
): NamedDraft[] {
  return drafts.map((draft, at) =>
    at === index && draft.transfer ? { ...draft, transfer: { ...draft.transfer, link } } : draft,
  );
}

/**
 * Two transactions as the sides of one transfer: a shared new `transferId`, no payee and no
 * category, as every transfer has. Each keeps its own date, amount, note, ID and import
 * hashes, since banks often post the two sides a day apart.
 */
export function linkSides(
  imported: Transaction,
  existing: Transaction,
): [Transaction, Transaction] {
  const transferId = newId();
  const asSide = (transaction: Transaction): Transaction => ({
    ...transaction,
    payee: '',
    categoryId: null,
    transferId,
  });
  return [asSide(imported), asSide(existing)];
}
