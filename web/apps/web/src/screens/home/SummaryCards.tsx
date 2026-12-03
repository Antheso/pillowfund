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

  const details: string[] = [
    t('home.spentOfBudgeted', {
      spent: money(summary.spent, currency, whole),
      budgeted: money(summary.budgeted, currency, whole),
    }),
  ];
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
      <h2 className="text-label font-normal text-muted-foreground">{t('home.leftToSpend')}</h2>
      <p className="mt-1.5 mb-3.5 text-hero font-bold tabular-nums">
        {money(summary.leftToSpend, currency, whole)}
      </p>
      <ProgressBar spent={summary.spent} limit={summary.budgeted} className="h-2.5" />
      <p className="mt-2.5 text-label text-muted-foreground tabular-nums">{details.join(' · ')}</p>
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
