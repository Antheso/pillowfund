import { describe, expect, it } from 'vitest';
import { budgetMonthDates, budgetMonthOf, budgetMonthProgress } from './budgetMonth.ts';
import { addMonths, nextDay } from './dates.ts';
import type { IsoDate } from './types.ts';

describe('budget months', () => {
  it('are calendar months with start day 1', () => {
    expect(budgetMonthOf('2026-12-01', 1)).toBe('2026-12');
    expect(budgetMonthOf('2026-12-31', 1)).toBe('2026-12');
    expect(budgetMonthDates('2026-02', 1)).toEqual({ first: '2026-02-01', last: '2026-02-28' });
    expect(budgetMonthProgress('2026-12-29', 1)).toEqual({ day: 29, days: 31, remaining: 2 });
  });

  it('are named after the month they start in with start days up to 15', () => {
    expect(budgetMonthDates('2026-12', 5)).toEqual({ first: '2026-12-05', last: '2027-01-04' });
    expect(budgetMonthOf('2027-01-04', 5)).toBe('2026-12');
    expect(budgetMonthOf('2027-01-05', 5)).toBe('2027-01');
    expect(budgetMonthDates('2026-12', 15)).toEqual({ first: '2026-12-15', last: '2027-01-14' });
  });

  it('are named after the month they end in with start days from 16', () => {
    expect(budgetMonthDates('2026-12', 16)).toEqual({ first: '2026-11-16', last: '2026-12-15' });
    expect(budgetMonthDates('2027-01', 25)).toEqual({ first: '2026-12-25', last: '2027-01-24' });
    expect(budgetMonthOf('2026-12-24', 25)).toBe('2026-12');
    expect(budgetMonthOf('2026-12-25', 25)).toBe('2027-01');
  });

  it("start on a short month's last day when the start day is past it", () => {
    expect(budgetMonthDates('2027-03', 31)).toEqual({ first: '2027-02-28', last: '2027-03-30' });
    expect(budgetMonthDates('2028-03', 31)).toEqual({ first: '2028-02-29', last: '2028-03-30' });
    expect(budgetMonthDates('2027-02', 31)).toEqual({ first: '2027-01-31', last: '2027-02-27' });
    expect(budgetMonthDates('2026-05', 31)).toEqual({ first: '2026-04-30', last: '2026-05-30' });
    expect(budgetMonthDates('2028-02', 30)).toEqual({ first: '2028-01-30', last: '2028-02-28' });
  });

  it('count progress through the budget month', () => {
    expect(budgetMonthProgress('2027-01-24', 25)).toEqual({ day: 31, days: 31, remaining: 0 });
    expect(budgetMonthProgress('2026-12-25', 25)).toEqual({ day: 1, days: 31, remaining: 30 });
  });

  for (const startDay of [1, 5, 15, 16, 25, 31]) {
    it(`never skip or repeat a name with start day ${startDay}, across years and Februaries`, () => {
      let date: IsoDate = '2026-12-01';
      let month = budgetMonthOf(date, startDay);
      for (let i = 0; i < 3 * 366; i++) {
        const { first, last } = budgetMonthDates(month, startDay);
        expect(date >= first && date <= last, `${date} in ${month}`).toBe(true);
        date = nextDay(date);
        const next = budgetMonthOf(date, startDay);
        if (next !== month) {
          expect(next).toBe(addMonths(month, 1));
          expect(date).toBe(nextDay(last));
          month = next;
        }
      }
    });
  }
});
