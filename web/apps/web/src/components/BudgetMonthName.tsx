import type { YearMonth } from '@pillowfund/core';
import { useFormatBudgetMonthDates, useFormatMonthTitle } from '@/app/format';

/**
 * A budget month's name, with its dates under it when the month start day isn't 1
 * ("January", then "25 Dec – 24 Jan"), for headings and the month picker.
 */
export function BudgetMonthName(props: { month: YearMonth; currentMonth: YearMonth }) {
  const formatMonthTitle = useFormatMonthTitle();
  const dates = useFormatBudgetMonthDates()(props.month);
  return (
    <span className="inline-flex flex-col items-start">
      <span>{formatMonthTitle(props.month, props.currentMonth)}</span>
      {/* Not drawn between flex items; screen readers need it between name and dates. */}{' '}
      {dates && <span className="text-small font-normal text-muted-foreground">{dates}</span>}
    </span>
  );
}
