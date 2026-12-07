import { addMonths, daysBetween, daysInMonth, monthOf, previousDay } from './dates.ts';
import type { IsoDate, YearMonth } from './types.ts';

// Budget months run from the month start day in Settings (1, or payday such as 25) to the day
// before the next one. Every month total, filter and heading goes through these functions.
//
// - A start day past a month's end starts that month on its last day (31 → 28 or 29 Feb).
// - With start days 1 to 15, a budget month is named after the calendar month it starts in
//   (5 Dec – 4 Jan is December); with 16 to 31, after the one it ends in (25 Dec – 24 Jan is
//   January, the month that payday's money is for). So consecutive budget months always have
//   consecutive names: the next and previous ones are `addMonths(month, ±1)`, and no name is
//   ever skipped or repeated.
// - Budgets are keyed by these names, so changing the start day relabels nothing stored.

/** The day a budget month starts in calendar month `month`. */
function startIn(month: YearMonth, startDay: number): IsoDate {
  const last = daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7)));
  return `${month}-${String(Math.min(startDay, last)).padStart(2, '0')}`;
}

/** How many months the name is ahead of the calendar month the budget month starts in. */
const nameOffset = (startDay: number) => (startDay <= 15 ? 0 : 1);

/** The budget month a date falls in. */
export function budgetMonthOf(date: IsoDate, startDay: number): YearMonth {
  const calendar = monthOf(date);
  const startsIn = date >= startIn(calendar, startDay) ? calendar : addMonths(calendar, -1);
  return addMonths(startsIn, nameOffset(startDay));
}

/** A budget month's first and last day. */
export function budgetMonthDates(
  month: YearMonth,
  startDay: number,
): { first: IsoDate; last: IsoDate } {
  const startsIn = addMonths(month, -nameOffset(startDay));
  return {
    first: startIn(startsIn, startDay),
    last: previousDay(startIn(addMonths(startsIn, 1), startDay)),
  };
}

/** How far into its budget month a date is: day 29 of 31, 2 days to go. */
export function budgetMonthProgress(
  date: IsoDate,
  startDay: number,
): { day: number; days: number; remaining: number } {
  const { first, last } = budgetMonthDates(budgetMonthOf(date, startDay), startDay);
  const day = daysBetween(first, date) + 1;
  const days = daysBetween(first, last) + 1;
  return { day, days, remaining: days - day };
}
