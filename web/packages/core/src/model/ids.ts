import type { YearMonth } from './types.ts';

/**
 * Budgets get a deterministic ID so two offline devices that both set a limit for the same
 * month and category produce one record, which sync merges, instead of two duplicates.
 */
export function budgetId(month: YearMonth, categoryId: string): string {
  return `${month}:${categoryId}`;
}
