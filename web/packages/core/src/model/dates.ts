import type { IsoDate, YearMonth } from './types.ts';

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

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}
