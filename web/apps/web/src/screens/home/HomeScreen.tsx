import { addMonths, monthOf, partOfDay, summarizeMonth, toIsoDate } from '@pillowfund/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useFormatMonthTitle } from '@/app/format';
import { sampleData } from '@/sample/sampleData';
import { PageTitle } from '../PageTitle';
import { BudgetsCard } from './BudgetsCard';
import { IncomeSpentCard, LeftToSpendCard } from './SummaryCards';
import { RecentCard } from './RecentCard';
import { UncountedNote } from './UncountedNote';

/** Home, from docs/mockups/Main.dc.html. Runs on sample data until build step 5. */
export function HomeScreen() {
  const { t } = useTranslation();
  const formatMonthTitle = useFormatMonthTitle();
  const [today] = useState(() => toIsoDate(new Date()));
  const currentMonth = monthOf(today);
  const [month, setMonth] = useState(currentMonth);
  const data = useMemo(() => sampleData(today), [today]);

  const summary = summarizeMonth({
    month,
    mainCurrency: data.settings.mainCurrency,
    accounts: data.accounts,
    categories: data.categories,
    transactions: data.transactions,
    budgets: data.budgets,
  });

  const name = data.settings.name ?? t('greeting.friend');
  const monthTitle = formatMonthTitle(month, currentMonth);

  return (
    <>
      <PageTitle page={t('nav.home')} />
      <div className="flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-label text-muted-foreground">
              {t(`greeting.${partOfDay(new Date().getHours())}`, { name })}
            </p>
            <h1 className="mt-0.5 text-page font-bold" aria-live="polite">
              {monthTitle}
            </h1>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              className="bg-card"
              aria-label={t('home.previousMonth')}
              onClick={() => setMonth((value) => addMonths(value, -1))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="bg-card"
              aria-label={t('home.nextMonth')}
              onClick={() => setMonth((value) => addMonths(value, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <LeftToSpendCard
            className="sm:col-span-2"
            summary={summary}
            currency={data.settings.mainCurrency}
            today={month === currentMonth ? today : undefined}
          />
          <IncomeSpentCard summary={summary} currency={data.settings.mainCurrency} />
        </div>

        <UncountedNote accounts={summary.uncountedAccounts} />

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <BudgetsCard
            lines={summary.budgets}
            categories={data.categories}
            currency={data.settings.mainCurrency}
          />
          <RecentCard
            month={month}
            today={today}
            transactions={data.transactions}
            accounts={data.accounts}
            categories={data.categories}
          />
        </div>
      </div>
    </>
  );
}
