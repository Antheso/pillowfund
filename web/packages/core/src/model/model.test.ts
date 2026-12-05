import { describe, expect, it } from 'vitest';
import {
  addMonths,
  isIsoDate,
  isYearMonth,
  monthOf,
  monthProgress,
  daysBetween,
  nextDay,
  partOfDay,
  previousDay,
  toIsoDate,
} from './dates.ts';
import { budgetId } from './ids.ts';
import { defaultSettings } from './types.ts';

describe('budgetId', () => {
  it('is the same on every device for the same month and category', () => {
    expect(budgetId('2026-12', 'groceries')).toBe('2026-12:groceries');
  });
});

describe('isIsoDate', () => {
  it.each(['2026-12-03', '2024-02-29', '2000-02-29', '2026-01-31'])('accepts %s', (value) => {
    expect(isIsoDate(value)).toBe(true);
  });

  it.each([
    '2026-02-29',
    '1900-02-29',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-1-3',
    '2026-12-03T10:00',
    '',
  ])('rejects %j', (value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe('isYearMonth', () => {
  it('accepts real months only', () => {
    expect(isYearMonth('2026-12')).toBe(true);
    expect(isYearMonth('2026-13')).toBe(false);
    expect(isYearMonth('2026-12-03')).toBe(false);
  });
});

describe('monthOf', () => {
  it('takes the month of a date', () => {
    expect(monthOf('2026-12-03')).toBe('2026-12');
  });
});

describe('toIsoDate', () => {
  it('uses the local calendar date, not UTC', () => {
    // 23:30 local time stays on the same local day, whatever the machine's time zone.
    expect(toIsoDate(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
    expect(toIsoDate(new Date(2026, 0, 1, 0, 15))).toBe('2026-01-01');
  });
});

describe('partOfDay', () => {
  it.each([
    [4, 'evening'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [17, 'afternoon'],
    [18, 'evening'],
    [23, 'evening'],
  ] as const)('%i:00 is %s', (hour, expected) => {
    expect(partOfDay(hour)).toBe(expected);
  });
});

describe('defaultSettings', () => {
  it('starts with the chosen main currency and calendar months', () => {
    expect(defaultSettings('UAH')).toEqual({
      id: 'settings',
      mainCurrency: 'UAH',
      monthStartDay: 1,
    });
  });
});

describe('addMonths', () => {
  it.each([
    ['2026-12', 1, '2027-01'],
    ['2026-01', -1, '2025-12'],
    ['2026-05', 0, '2026-05'],
    ['2026-03', -15, '2024-12'],
    ['2026-03', 24, '2028-03'],
  ] as const)('%s %+i → %s', (month, count, expected) => {
    expect(addMonths(month, count)).toBe(expected);
  });
});

describe('monthProgress', () => {
  it('counts the day and what is left of the month', () => {
    expect(monthProgress('2026-12-29')).toEqual({ day: 29, daysInMonth: 31, remaining: 2 });
    expect(monthProgress('2024-02-01')).toEqual({ day: 1, daysInMonth: 29, remaining: 28 });
  });
});

describe('previousDay', () => {
  it.each([
    ['2026-12-03', '2026-12-02'],
    ['2026-12-01', '2026-11-30'],
    ['2026-01-01', '2025-12-31'],
    ['2024-03-01', '2024-02-29'],
  ])('%s → %s', (date, expected) => {
    expect(previousDay(date)).toBe(expected);
  });
});

describe('nextDay', () => {
  it.each([
    ['2026-12-03', '2026-12-04'],
    ['2026-11-30', '2026-12-01'],
    ['2026-12-31', '2027-01-01'],
    ['2028-02-28', '2028-02-29'],
    ['2026-02-28', '2026-03-01'],
  ])('%s → %s', (date, expected) => {
    expect(nextDay(date)).toBe(expected);
  });
});

describe('daysBetween', () => {
  it('counts whole days in either order, across months and years', () => {
    expect(daysBetween('2026-11-30', '2026-12-02')).toBe(2);
    expect(daysBetween('2027-01-01', '2026-12-31')).toBe(1);
    expect(daysBetween('2026-11-02', '2026-11-02')).toBe(0);
  });
});
