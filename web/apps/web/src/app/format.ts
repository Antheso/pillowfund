import {
  amountInputText,
  budgetMonthDates,
  formatMoney,
  intlLocales,
  previousDay,
  type Cents,
  type Currency,
  type FormatMoneyOptions,
  type IsoDate,
  type YearMonth,
} from '@pillowfund/core';
import { useSettings } from '@/data/queries';
import { useTranslation } from 'react-i18next';
import { useLocale } from './i18n';
import type { Locale } from '@pillowfund/core';

/** A saved amount as text to edit in a `MoneyField`; empty when there's none yet. */
export function useFormatAmountInput() {
  const locale = useLocale();
  return (cents: Cents | null) => (cents === null ? '' : amountInputText(cents, locale));
}

/** `formatMoney` bound to the current language. */
export function useFormatMoney() {
  const locale = useLocale();
  return (cents: Cents, currency: Currency, options?: FormatMoneyOptions) =>
    formatMoney(cents, currency, locale, options);
}

/** A local `Date` at midnight for a `'YYYY-MM-DD'` string (never parsed as UTC). */
export function dateFromIso(date: IsoDate): Date {
  return new Date(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  );
}

/** "December", or "December 2025" outside the current year; capitalized for headings. */
export function useFormatMonthTitle() {
  const locale = useLocale();
  return (month: YearMonth, currentMonth: YearMonth) => {
    const sameYear = month.slice(0, 4) === currentMonth.slice(0, 4);
    const text = new Intl.DateTimeFormat(intlLocales[locale], {
      month: 'long',
      ...(sameYear ? {} : { year: 'numeric' }),
    }).format(dateFromIso(`${month}-01`));
    return capitalizeFirst(text, locale);
  };
}

/**
 * "25 Dec – 24 Jan": a budget month's dates, shown under its name so the name never has to be
 * guessed. `undefined` with start day 1, where budget months are calendar months.
 */
export function useFormatBudgetMonthDates() {
  const locale = useLocale();
  const { monthStartDay } = useSettings();
  const format = new Intl.DateTimeFormat(intlLocales[locale], { day: 'numeric', month: 'short' });
  return (month: YearMonth) => {
    if (monthStartDay === 1) return undefined;
    const { first, last } = budgetMonthDates(month, monthStartDay);
    // Not formatRange: it adds both years when the dates straddle New Year.
    return `${format.format(dateFromIso(first))} – ${format.format(dateFromIso(last))}`;
  };
}

/**
 * "Tuesday, 1 December" for day headers older than yesterday. Capitalized because it's a
 * heading: Ukrainian writes weekdays and months in lowercase ("вівторок, 1 грудня"), but a
 * heading starts like a sentence ("Вівторок, 1 грудня").
 */
export function useFormatDay() {
  const locale = useLocale();
  return (date: IsoDate) => {
    const text = new Intl.DateTimeFormat(intlLocales[locale], {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dateFromIso(date));
    return capitalizeFirst(text, locale);
  };
}

/** "Today", "Yesterday", or the day as a heading, as seen from `today`. */
export function useDayLabel(today: IsoDate) {
  const { t } = useTranslation();
  const formatDay = useFormatDay();
  const yesterday = previousDay(today);
  return (date: IsoDate) =>
    date === today ? t('dates.today') : date === yesterday ? t('dates.yesterday') : formatDay(date);
}

/** "29 Nov", or "29 Nov 2025" outside the current year: compact, for rows in a long list. */
export function useFormatShortDate() {
  const locale = useLocale();
  return (date: IsoDate) =>
    new Intl.DateTimeFormat(intlLocales[locale], {
      day: 'numeric',
      month: 'short',
      ...(date.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }),
    }).format(dateFromIso(date));
}

/** The twelve month names, January first, capitalized: "June", "Червень". */
export function useMonthNames(): string[] {
  const locale = useLocale();
  const format = new Intl.DateTimeFormat(intlLocales[locale], { month: 'long' });
  return Array.from({ length: 12 }, (_, index) =>
    capitalizeFirst(format.format(new Date(2026, index, 1)), locale),
  );
}

/**
 * "Euro", "Українська гривня": a currency's name in the current language, capitalized to start
 * a label, or `inSentence` as the language writes it mid-sentence ("польський злотий"; English names stay capitalized).
 * Takes any code, since an import file may be in a currency Pillowfund doesn't support.
 */
export function useFormatCurrencyName() {
  const locale = useLocale();
  return (currency: string, position: 'label' | 'inSentence' = 'label') => {
    // `of` throws on anything but a three-letter code, and a file's currency cell can hold anything.
    if (!/^[A-Z]{3}$/.test(currency)) return currency;
    const name =
      new Intl.DisplayNames(intlLocales[locale], { type: 'currency' }).of(currency) ?? currency;
    return position === 'label' ? capitalizeFirst(name, locale) : name;
  };
}

/** "Swedbank card and Monobank", in the current language. */
export function useFormatList() {
  const locale = useLocale();
  return (items: readonly string[]) =>
    new Intl.ListFormat(intlLocales[locale], { type: 'conjunction' }).format(items);
}

/** Upper-cases the first letter by the language's rules, leaving the rest as `Intl` wrote it. */
function capitalizeFirst(text: string, locale: Locale): string {
  return text.charAt(0).toLocaleUpperCase(intlLocales[locale]) + text.slice(1);
}
