import { addMonths, type YearMonth } from '@pillowfund/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MonthPicker } from '@/components/MonthPicker';
import { Button } from '@/components/ui/button';

interface MonthProps {
  month: YearMonth;
  onChange: (month: YearMonth) => void;
}

/**
 * Previous and next month. `outline` stands on the page as card-colored buttons; `ghost`
 * sits in a toolbar. For a layout that puts the picker elsewhere, such as in a heading.
 */
export function MonthSteps(props: MonthProps & { variant: 'outline' | 'ghost' }) {
  const { t } = useTranslation();
  const appearance = {
    variant: props.variant,
    className: props.variant === 'outline' ? 'bg-card' : '',
  };
  return (
    <>
      <Button
        {...appearance}
        size="icon"
        aria-label={t('home.previousMonth')}
        onClick={() => props.onChange(addMonths(props.month, -1))}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Button
        {...appearance}
        size="icon"
        aria-label={t('home.nextMonth')}
        onClick={() => props.onChange(addMonths(props.month, 1))}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </>
  );
}

/** Previous, next, then the month picker, in a row: a screen's month toolbar. */
export function MonthSwitcher(props: MonthProps & { currentMonth: YearMonth }) {
  return (
    <>
      <MonthSteps variant="ghost" month={props.month} onChange={props.onChange} />
      <span className="ml-2" aria-live="polite">
        <MonthPicker
          month={props.month}
          currentMonth={props.currentMonth}
          onChange={props.onChange}
          className="text-body font-semibold"
        />
      </span>
    </>
  );
}
