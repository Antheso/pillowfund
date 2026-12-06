import { monthProgress, type Currency, type IsoDate, type MonthSummary } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '@/app/format';
import { ProgressBar } from './ProgressBar';
import { Card } from '@/components/Card';

export function LeftToSpendCard(props: {
  summary: MonthSummary;
  currency: Currency;
  /** Set for the current month, to show how far into it we are. */
  today: IsoDate | undefined;
  className?: string | undefined;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const { summary, currency, today } = props;
  const whole = { wholeUnits: true } as const;

  // Without budgets there's nothing to be left or over: the card shows what was spent.
  const budgeted = summary.budgeted > 0;
  const over = summary.leftToSpend < 0;
  const details: string[] = budgeted
    ? [
        t('home.spentOfBudgeted', {
          spent: money(summary.spent, currency, whole),
          budgeted: money(summary.budgeted, currency, whole),
        }),
      ]
    : [];
  if (today) {
    const progress = monthProgress(today);
    details.push(
      t('home.monthProgress', {
        elapsed: t('home.days', { count: progress.day }),
        remaining: progress.remaining,
      }),
    );
  }

  return (
    <Card className={props.className}>
      <h2 className="text-label font-normal text-muted-foreground">
        {budgeted ? t('home.leftToSpend') : t('home.spentThisMonth')}
      </h2>
      {!budgeted ? (
        <p className="mt-1.5 mb-3.5 text-hero font-bold tabular-nums">
          {money(summary.spent, currency, whole)}
        </p>
      ) : over ? (
        <p className="mt-1.5 mb-3.5 text-stat font-bold text-over-foreground tabular-nums">
          {t('budget.over', { amount: money(-summary.leftToSpend, currency, whole) })}
        </p>
      ) : (
        <p className="mt-1.5 mb-3.5 text-hero font-bold tabular-nums">
          {money(summary.leftToSpend, currency, whole)}
        </p>
      )}
      {budgeted && <ProgressBar spent={summary.spent} limit={summary.budgeted} className="h-2.5" />}
      {details.length > 0 && (
        <p className="mt-2.5 text-label text-muted-foreground tabular-nums">
          {details.join(' · ')}
        </p>
      )}
    </Card>
  );
}

export function IncomeSpentCard(props: { summary: MonthSummary; currency: Currency }) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const { summary, currency } = props;
  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-label font-normal text-muted-foreground">{t('home.income')}</h2>
        <p className="mt-1 text-stat font-bold text-income tabular-nums">
          {money(summary.income, currency, { wholeUnits: true, sign: 'always' })}
        </p>
      </div>
      <div>
        <h2 className="text-label font-normal text-muted-foreground">{t('home.spent')}</h2>
        <p className="mt-1 text-stat font-bold tabular-nums">
          {money(summary.spent, currency, { wholeUnits: true })}
        </p>
      </div>
    </Card>
  );
}
