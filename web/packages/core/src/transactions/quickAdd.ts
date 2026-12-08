import { accountsByName } from '../accounts/accounts.ts';
import { defaultCategoryId } from '../model/defaults.ts';
import type { Account, Category, Transaction } from '../model/types.ts';
import { currencyMarks, type Currency } from '../money/currency.ts';
import { parseMoney, type Cents } from '../money/money.ts';

/** What quick add read from a line like `12.50 coffee`. */
export interface QuickAddText {
  /**
   * Signed: spending is negative unless the amount starts with `+` (`+2400 salary`).
   * `null` when the line has no amount yet, or it's zero.
   */
  amount: Cents | null;
  /** Everything else, first letter capitalized; `''` when there's nothing else. */
  payee: string;
}

/**
 * Reads a quick-add line. The amount may come first or last (`12.50 coffee`, `кава 85`), with
 * either decimal separator (`12,50`) and an optional currency mark (`€12`, `250 грн`); the
 * account decides the currency, so marks are dropped. The rest is the payee.
 *
 * Quick add is mostly for spending, so a bare amount means money out; `+` marks income, and
 * an explicit `-` is accepted too.
 */
export function parseQuickAdd(text: string): QuickAddText {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((word) => word !== '' && !isCurrencyMark(word));

  let amount: Cents | null = null;
  const firstAmount = words.length > 0 ? signedAmount(words[0] ?? '') : null;
  if (firstAmount !== null) {
    amount = firstAmount;
    words.shift();
  } else if (words.length > 1) {
    const lastAmount = signedAmount(words.at(-1) ?? '');
    if (lastAmount !== null) {
      amount = lastAmount;
      words.pop();
    }
  }

  return { amount, payee: capitalizeFirst(words.join(' ')) };
}

/** Typed amount → signed cents: negative unless written with `+`. `null` for zero or text. */
function signedAmount(word: string): Cents | null {
  const cents = parseMoney(word);
  if (cents === null || cents === 0) return null;
  return word.startsWith('+') ? Math.abs(cents) : -Math.abs(cents);
}

function isCurrencyMark(word: string): boolean {
  const lower = word.toLowerCase();
  return currencyMarks().some((mark) => mark.toLowerCase() === lower);
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface PickAccountInput {
  /** Active accounts only. */
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  mainCurrency: Currency;
  /** The account quick add used last on this device, if any. */
  preferredId: string | null;
}

/**
 * Where a quick-added transaction goes by default: the account used last on this device;
 * otherwise the account of the most recent transaction; otherwise the first account in the
 * main currency, then any account, by name. Storage order is never used: IndexedDB returns
 * records sorted by their random IDs, which would make the choice arbitrary.
 */
export function pickAccount(input: PickAccountInput): Account | undefined {
  const { accounts } = input;
  const preferred = accounts.find((account) => account.id === input.preferredId);
  if (preferred) return preferred;

  let latest: Transaction | undefined;
  for (const transaction of input.transactions) {
    if (
      (!latest || transaction.date > latest.date) &&
      accounts.some((account) => account.id === transaction.accountId)
    ) {
      latest = transaction;
    }
  }
  const recent = accounts.find((account) => account.id === latest?.accountId);
  if (recent) return recent;

  const byName = accountsByName(accounts);
  return byName.find((account) => account.currency === input.mainCurrency) ?? byName[0];
}

/** Lower case, single spaces: "  Rimi   Vilnius " and "rimi vilnius" are the same payee. */
export function payeeKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}
