import type { YearMonth } from './types.ts';

/**
 * Budgets get a deterministic ID so two offline devices that both set a limit for the same
 * month and category produce one record, which sync merges, instead of two duplicates.
 */
export function budgetId(month: YearMonth, categoryId: string): string {
  return `${month}:${categoryId}`;
}

/**
 * A random ID for a record only this device creates (an account, a transaction). Uses the
 * platform's `crypto`, which browsers, Web Workers, Node and React Native (with Expo's
 * polyfill) all provide.
 */
export function newId(): string {
  return crypto.randomUUID();
}

// Core compiles without DOM or Node types, so browser-only APIs can't creep in. `crypto` is
// in every runtime core targets; this declares the one function used here.
declare const crypto: { randomUUID(): string };
