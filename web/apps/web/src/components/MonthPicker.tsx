import { type YearMonth } from '@pillowfund/core';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatBudgetMonthDates, useMonthNames } from '@/app/format';
import { BudgetMonthName } from '@/components/BudgetMonthName';
import { useMediaQuery, wideScreen } from '@/app/media';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

interface Props {
  month: YearMonth;
  currentMonth: YearMonth;
  onChange: (month: YearMonth) => void;
  /** Text size and weight of the month name. */
  className?: string;
}

/**
 * The month's name as a button that opens a month grid: a popover on wide screens, a bottom
 * sheet on phones. "This month" jumps back to now.
 */
export function MonthPicker(props: Props) {
  const { t } = useTranslation();
  const wide = useMediaQuery(wideScreen);
  const [open, setOpen] = useState(false);
  const grid = useRef<HTMLDivElement>(null);

  const pick = (month: YearMonth) => {
    props.onChange(month);
    setOpen(false);
  };
  const focusGrid = (event: Event) => {
    event.preventDefault();
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  };

  const trigger = (
    <button
      type="button"
      className={cn(
        '-mx-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring',
        props.className,
      )}
    >
      <BudgetMonthName month={props.month} currentMonth={props.currentMonth} />
      <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
  const content = (
    <MonthGrid ref={grid} month={props.month} currentMonth={props.currentMonth} onPick={pick} />
  );

  if (wide) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent
          aria-label={t('monthPicker.title')}
          className="w-80"
          onOpenAutoFocus={focusGrid}
        >
          {content}
        </PopoverContent>
      </Popover>
    );
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="bottom"
        closeLabel={t('nav.close')}
        aria-describedby={undefined}
        className="max-h-dvh gap-5 overflow-y-auto p-6"
        onOpenAutoFocus={focusGrid}
      >
        <SheetHeader className="p-0">
          <SheetTitle className="text-heading font-bold">{t('monthPicker.title')}</SheetTitle>
        </SheetHeader>
        {content}
      </SheetContent>
    </Sheet>
  );
}

const columns = 3;

function MonthGrid({
  ref,
  month,
  currentMonth,
  onPick,
}: {
  ref: React.Ref<HTMLDivElement>;
  month: YearMonth;
  currentMonth: YearMonth;
  onPick: (month: YearMonth) => void;
}) {
  const { t } = useTranslation();
  const names = useMonthNames();
  const formatDates = useFormatBudgetMonthDates();
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const [active, setActive] = useState(Number(month.slice(5, 7)) - 1);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const valueOf = (index: number): YearMonth => `${year}-${String(index + 1).padStart(2, '0')}`;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = active + step;
    if (next < 0 || next > 11) return;
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('monthPicker.previousYear')}
          onClick={() => setYear((value) => value - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="text-body font-semibold tabular-nums" aria-live="polite">
          {year}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('monthPicker.nextYear')}
          onClick={() => setYear((value) => value + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div
        ref={ref}
        role="group"
        aria-label={String(year)}
        className="grid grid-cols-3 gap-1"
        onKeyDown={onKeyDown}
      >
        {names.map((name, index) => {
          const value = valueOf(index);
          const selected = value === month;
          const dates = formatDates(value);
          return (
            <button
              key={name}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              tabIndex={index === active ? 0 : -1}
              aria-current={selected ? 'true' : undefined}
              onClick={() => onPick(value)}
              onFocus={() => setActive(index)}
              className={cn(
                'min-h-11 rounded-md px-2 py-1 text-label outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring',
                value === currentMonth && 'font-semibold text-link',
                selected && 'bg-primary font-semibold text-primary-foreground hover:bg-primary',
              )}
            >
              {name}{' '}
              {dates && (
                <span
                  className={cn(
                    'block text-caption font-normal',
                    selected ? 'text-primary-foreground' : 'text-muted-foreground',
                  )}
                >
                  {dates}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <Button variant="outline" onClick={() => onPick(currentMonth)}>
        {t('monthPicker.thisMonth')}
      </Button>
    </div>
  );
}
