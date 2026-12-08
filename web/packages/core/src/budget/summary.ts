import { budgetMonthDates } from '../model/budgetMonth.ts';
import type { Account, Budget, Category, Transaction, YearMonth } from '../model/types.ts';
import type { Currency } from '../money/currency.ts';
import type { Cents } from '../money/money.ts';

export interface BudgetLine {
  categoryId: string;
  limit: Cents;
  /** Net spending in the category: refunds reduce it. */
  spent: Cents;
  /** `limit − spent`; negative when over budget. */
  left: Cents;
}

export interface MonthSummary {
  /** Money in, from income categories (and uncategorized money in). */
  income: Cents;
  /** Money out, net of refunds, across all spending, budgeted or not. */
  spent: Cents;
  /** The sum of this month's budget limits. */
  budgeted: Cents;
  /** `budgeted − spent`: the big number on Home. Negative when over. */
  leftToSpend: Cents;
  budgets: BudgetLine[];
  /** Accounts in another currency, left out of every total until conversion exists. */
  uncountedAccounts: Account[];
}

export interface MonthSummaryInput {
  /** A budget month, as `monthStartDay` (from Settings) lays it out. */
  month: YearMonth;
  monthStartDay: number;
  mainCurrency: Currency;
  accounts: readonly Account[];
  categories: readonly Category[];
  transactions: readonly Transaction[];
  budgets: readonly Budget[];
}

/**
 * Totals for one month, computed from transactions (balances and totals are never stored).
 *
 * - Only accounts in the main currency count; others are listed in `uncountedAccounts`.
 * - Transfers never count: they move money between your own accounts.
 * - A transaction is income when its category is an income category, or when it is
 *   uncategorized money in. Everything else is spending, so a refund in Groceries
 *   lowers Groceries spending instead of looking like income.
 */
export function summarizeMonth(input: MonthSummaryInput): MonthSummary {
  const { month, mainCurrency, accounts, categories, transactions, budgets } = input;
  const { first, last } = budgetMonthDates(month, input.monthStartDay);

  const countedAccountIds = new Set(
    accounts.filter((account) => account.currency === mainCurrency).map((account) => account.id),
  );
  const incomeCategoryIds = new Set(
    categories.filter((category) => category.kind === 'income').map((category) => category.id),
  );

  let income = 0;
  let spent = 0;
  const spentByCategory = new Map<string, Cents>();

  for (const transaction of transactions) {
    if (transaction.date < first || transaction.date > last) continue;
    if (!countedAccountIds.has(transaction.accountId)) continue;
    if (transaction.transferId !== undefined) continue;

    const { amount, categoryId } = transaction;
    const isIncome = categoryId === null ? amount > 0 : incomeCategoryIds.has(categoryId);

    if (isIncome) {
      income += amount;
    } else {
      spent -= amount;
      if (categoryId !== null) {
        spentByCategory.set(categoryId, (spentByCategory.get(categoryId) ?? 0) - amount);
      }
    }
  }

  const budgetLines = budgets
    .filter((budget) => budget.month === month)
    .map((budget): BudgetLine => {
      const categorySpent = spentByCategory.get(budget.categoryId) ?? 0;
      return {
        categoryId: budget.categoryId,
        limit: budget.amount,
        spent: categorySpent,
        left: budget.amount - categorySpent,
      };
    });

  const budgeted = budgetLines.reduce((sum, line) => sum + line.limit, 0);

  return {
    income,
    spent,
    budgeted,
    leftToSpend: budgeted - spent,
    budgets: budgetLines,
    uncountedAccounts: accounts.filter(
      (account) => account.currency !== mainCurrency && !account.archived,
    ),
  };
}
