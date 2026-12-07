import { addMonths, monthOf, partOfDay, summarizeMonth, toIsoDate } from '@pillowfund/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MonthPicker } from '@/components/MonthPicker';
import { InlineQuickAdd } from '@/components/quickAdd/InlineQuickAdd';
import { Button } from '@/components/ui/button';
import { useFormatMonthTitle } from '@/app/format';
import { useCollection, useSettings } from '@/data/queries';
import { PageTitle } from '../PageTitle';
import { BudgetsCard } from './BudgetsCard';
import { FirstSteps } from './FirstSteps';
import { IncomeSpentCard, LeftToSpendCard } from './SummaryCards';
import { RecentCard } from './RecentCard';
import { UncountedNote } from './UncountedNote';

/**
 * Home, from docs/mockups/Main.dc.html. Until there's a first transaction it shows the
 * first-time layout instead (docs/mockups/HomeEmpty.dc.html).
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const formatMonthTitle = useFormatMonthTitle();
  const settings = useSettings();
  const accounts = useCollection('accounts');
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const budgets = useCollection('budgets');

  const heading = useRef<HTMLHeadingElement>(null);
  const [today] = useState(() => toIsoDate(new Date()));
  const currentMonth = monthOf(today);
  const [month, setMonth] = useState(currentMonth);
  const firstTime = transactions.length === 0;

  const greeting = t(`greeting.${partOfDay(new Date().getHours())}`, {
    name: settings.name ?? t('greeting.friend'),
  });

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-label text-muted-foreground">{greeting}</p>
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-0.5 text-page font-bold outline-none"
          aria-live="polite"
        >
          {firstTime ? (
            formatMonthTitle(month, currentMonth)
          ) : (
            <MonthPicker month={month} currentMonth={currentMonth} onChange={setMonth} />
          )}
        </h1>
      </div>
      {!firstTime && (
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
      )}
    </header>
  );

  // Quick add needs an account to put things in; until there is one, FirstSteps invites
  // adding it.
  const hasAccount = accounts.some((account) => !account.archived);
  const quickAdd = hasAccount && <InlineQuickAdd />;

  if (firstTime) {
    return (
      <>
        <PageTitle page={t('nav.home')} />
        <div className="flex flex-col gap-6">
          {header}
          {quickAdd}
          <FirstSteps hasAccount={hasAccount} focusFallback={() => heading.current} />
        </div>
      </>
    );
  }

  const summary = summarizeMonth({
    month,
    mainCurrency: settings.mainCurrency,
    accounts,
    categories,
    transactions,
    budgets,
  });

  return (
    <>
      <PageTitle page={t('nav.home')} />
      <div className="flex flex-col gap-6">
        {header}
        {quickAdd}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <LeftToSpendCard
            className="sm:col-span-2"
            summary={summary}
            currency={settings.mainCurrency}
            today={month === currentMonth ? today : undefined}
          />
          <IncomeSpentCard summary={summary} currency={settings.mainCurrency} />
        </div>

        <UncountedNote accounts={summary.uncountedAccounts} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <BudgetsCard
            lines={summary.budgets}
            categories={categories}
            currency={settings.mainCurrency}
          />
          <RecentCard
            month={month}
            today={today}
            transactions={transactions}
            accounts={accounts}
            categories={categories}
          />
        </div>
      </div>
    </>
  );
}
