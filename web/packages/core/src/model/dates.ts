import type { IsoDate, Timestamp, YearMonth } from './types.ts';

const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const yearMonthPattern = /^(\d{4})-(\d{2})$/;

/** True for a real calendar date in `'YYYY-MM-DD'` form (so not `'2026-02-30'`). */
export function isIsoDate(value: string): value is IsoDate {
  const match = isoDatePattern.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** True for `'YYYY-MM'` with a month from 01 to 12. */
export function isYearMonth(value: string): value is YearMonth {
  const match = yearMonthPattern.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/** `'2026-12-03'` → `'2026-12'`. */
export function monthOf(date: IsoDate): YearMonth {
  return date.slice(0, 7);
}

/**
 * The local calendar date of a moment, as the user sees it on their device. This is the
 * one place a `Date` turns into the `'YYYY-MM-DD'` strings the rest of the app uses.
 */
export function toIsoDate(moment: Date): IsoDate {
  const year = String(moment.getFullYear()).padStart(4, '0');
  const month = String(moment.getMonth() + 1).padStart(2, '0');
  const day = String(moment.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening';

/** For the greeting: morning 5–11, afternoon 12–17, evening otherwise. */
export function partOfDay(hour: number): PartOfDay {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** `'2026-12'` → `{ year: 2026, month: 12 }`. */
function parseYearMonth(value: YearMonth): { year: number; month: number } {
  return { year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) };
}

function formatYearMonth(year: number, month: number): YearMonth {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** `addMonths('2026-12', 1)` → `'2027-01'`; works backwards with negative counts. */
export function addMonths(value: YearMonth, count: number): YearMonth {
  const { year, month } = parseYearMonth(value);
  const index = year * 12 + (month - 1) + count;
  return formatYearMonth(Math.floor(index / 12), (index % 12) + 1);
}

/** How far into its month a date is: `'2026-12-29'` → day 29 of 31, 2 days to go. */
export function monthProgress(date: IsoDate): {
  day: number;
  daysInMonth: number;
  remaining: number;
} {
  const { year, month } = parseYearMonth(monthOf(date));
  const day = Number(date.slice(8, 10));
  const total = daysInMonth(year, month);
  return { day, daysInMonth: total, remaining: total - day };
}

/** `'2026-12-03'` → `'2026-12-02'`; crosses months and years. */
export function previousDay(date: IsoDate): IsoDate {
  const day = Number(date.slice(8, 10));
  if (day > 1) return `${date.slice(0, 8)}${String(day - 1).padStart(2, '0')}`;
  const previousMonth = addMonths(monthOf(date), -1);
  const { year, month } = parseYearMonth(previousMonth);
  return `${previousMonth}-${String(daysInMonth(year, month)).padStart(2, '0')}`;
}

/** `'2026-12-31'` → `'2027-01-01'`; crosses months and years. */
export function nextDay(date: IsoDate): IsoDate {
  const { year, month } = parseYearMonth(monthOf(date));
  const day = Number(date.slice(8, 10));
  if (day < daysInMonth(year, month)) {
    return `${date.slice(0, 8)}${String(day + 1).padStart(2, '0')}`;
  }
  return `${addMonths(monthOf(date), 1)}-01`;
}

/** Whole days between two dates, in either order: `('2026-11-30', '2026-12-02')` → 2. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const day = (date: IsoDate) =>
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.abs(day(a) - day(b)) / 86_400_000;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** This moment, as a `Timestamp`. */
export function now(): Timestamp {
  return new Date().toISOString();
}
