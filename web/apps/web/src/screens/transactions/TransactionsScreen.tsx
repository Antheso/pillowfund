import {
  addMonths,
  groupings,
  groupTransactions,
  budgetMonthDates,
  budgetMonthOf,
  previousDay,
  queryTransactions,
  toIsoDate,
  totalsByCurrency,
  transfersGroup,
  uncategorized,
  type Account,
  type Category,
  type CurrencyTotals,
  type IsoDate,
  type Transaction,
  type TransactionGroup,
} from '@pillowfund/core';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMediaQuery, wideScreen } from '@/app/media';
import { useFormatDay, useFormatMoney } from '@/app/format';
import { Card } from '@/components/Card';
import { MonthPicker } from '@/components/MonthPicker';
import { useTransferText } from '@/components/useTransferText';
import { Button } from '@/components/ui/button';
import { useCollection, useSettings } from '@/data/queries';
import { cn } from '@/lib/utils';
import { PageTitle } from '../PageTitle';
import { TransactionEditor } from './TransactionEditor';
import { TransactionFilters } from './TransactionFilters';
import { useTransactionFilters } from './useTransactionFilters';

/**
 * Transactions (docs/mockups/Transactions.dc.html): one month, filtered and grouped, with a
 * summary bar for whatever is shown. A row opens the editor; "Add transaction" opens it empty.
 */
export function TransactionsScreen() {
  const { t } = useTranslation();
  const settings = useSettings();
  const accounts = useCollection('accounts');
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const wide = useMediaQuery(wideScreen);

  const [today] = useState(() => toIsoDate(new Date()));
  const currentMonth = budgetMonthOf(today, settings.monthStartDay);
  const filters = useTransactionFilters(currentMonth);
  // Kept while the drawer animates closed, so its contents don't vanish mid-slide.
  const [editor, setEditor] = useState<{ open: boolean; transaction: Transaction | null }>({
    open: false,
    transaction: null,
  });

  const shown = queryTransactions(transactions, {
    month: filters.month,
    monthStartDay: settings.monthStartDay,
    accountId: filters.accountId,
    categoryId: filters.categoryId,
    search: filters.search,
  });
  const options = {
    accounts,
    categories,
    mainCurrency: settings.mainCurrency,
    all: transactions,
  };
  const groups = groupTransactions(shown, filters.group, options);
  const totals = totalsByCurrency(shown, accounts, settings.mainCurrency);
  const title = t('nav.transactions');

  return (
    <>
      <PageTitle page={title} />
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <h1 className="text-page font-bold">{title}</h1>
          <div className="flex flex-1 items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('home.previousMonth')}
              onClick={() => filters.setMonth(addMonths(filters.month, -1))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('home.nextMonth')}
              onClick={() => filters.setMonth(addMonths(filters.month, 1))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
            <span className="ml-2" aria-live="polite">
              <MonthPicker
                month={filters.month}
                currentMonth={currentMonth}
                onChange={filters.setMonth}
                className="text-body font-semibold"
              />
            </span>
            <Button
              className="ml-auto"
              size={wide ? 'default' : 'icon'}
              aria-label={wide ? undefined : t('transactions.add')}
              onClick={() => setEditor({ open: true, transaction: null })}
            >
              {wide ? t('transactions.add') : <Plus aria-hidden="true" />}
            </Button>
          </div>
        </header>

        <TransactionFilters filters={filters} accounts={accounts} categories={categories} />

        <SummaryBar
          totals={totals}
          count={groups.reduce((sum, group) => sum + group.items.length, 0)}
        />

        {shown.length === 0 ? (
          <Card>
            {filters.filtered ? (
              <div className="flex flex-wrap items-center gap-4">
                <p className="text-body text-muted-foreground">{t('transactions.noMatches')}</p>
                <Button variant="outline" onClick={filters.clear}>
                  {t('transactions.clearFilters')}
                </Button>
              </div>
            ) : (
              <p className="text-body text-muted-foreground">{t('transactions.empty')}</p>
            )}
          </Card>
        ) : (
          <Card className="pt-2 pb-4">
            {groups.map((group) => (
              <GroupSection
                key={group.key}
                group={group}
                by={filters.group}
                today={today}
                accounts={accounts}
                categories={categories}
                onOpen={(transaction) => setEditor({ open: true, transaction })}
              />
            ))}
          </Card>
        )}
      </div>

      <TransactionEditor
        open={editor.open}
        onOpenChange={(open) => setEditor((previous) => ({ ...previous, open }))}
        transaction={editor.transaction}
        defaultDate={
          filters.month === currentMonth
            ? today
            : budgetMonthDates(filters.month, settings.monthStartDay).first
        }
      />
    </>
  );
}

/** In, out and net for what's shown: one line per currency, never added together. */
function SummaryBar(props: { totals: CurrencyTotals[]; count: number }) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  if (props.count === 0) return null;
  return (
    <Card className="flex flex-col gap-4 px-6 py-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        {props.totals.map((totals) => (
          <dl
            key={totals.currency}
            className="grid w-full grid-cols-3 gap-x-4 gap-y-2 sm:flex sm:w-auto sm:items-end sm:gap-x-8"
          >
            {props.totals.length > 1 && (
              <div className="col-span-3 justify-self-start sm:w-14 sm:self-end sm:pb-1">
                <dt className="sr-only">{t('accountForm.currency')}</dt>
                <dd className="inline-block rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground">
                  {totals.currency}
                </dd>
              </div>
            )}
            <div className="sm:min-w-32">
              <dt className="text-small text-muted-foreground">{t('transactions.in')}</dt>
              <dd
                className={cn(
                  'mt-0.5 text-label font-bold whitespace-nowrap tabular-nums min-[400px]:text-body sm:text-title',
                  totals.in > 0 && 'text-income',
                )}
              >
                {money(totals.in, totals.currency, { sign: 'always' })}
              </dd>
            </div>
            <div className="sm:min-w-32">
              <dt className="text-small text-muted-foreground">{t('transactions.out')}</dt>
              <dd className="mt-0.5 text-label font-bold whitespace-nowrap tabular-nums min-[400px]:text-body sm:text-title">
                {money(Math.abs(totals.out), totals.currency)}
              </dd>
            </div>
            <div className="sm:min-w-32">
              <dt className="text-small text-muted-foreground">{t('transactions.net')}</dt>
              <dd className="mt-0.5 text-label font-bold whitespace-nowrap tabular-nums min-[400px]:text-body sm:text-title">
                {money(totals.net, totals.currency, { sign: 'always' })}
              </dd>
            </div>
          </dl>
        ))}
      </div>
      <p className="shrink-0 text-small text-muted-foreground sm:pb-1">
        {t('transactions.shown', { count: props.count })}
      </p>
    </Card>
  );
}

function GroupSection(props: {
  group: TransactionGroup;
  by: (typeof groupings)[number];
  today: IsoDate;
  accounts: readonly Account[];
  categories: readonly Category[];
  onOpen: (transaction: Transaction) => void;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const formatDay = useFormatDay();
  const headingId = useId();
  const accounts = new Map(props.accounts.map((account) => [account.id, account]));
  const categories = new Map(props.categories.map((category) => [category.id, category]));
  const transferText = useTransferText(accounts);

  const yesterday = previousDay(props.today);
  const dayLabel = (date: IsoDate) =>
    date === props.today
      ? t('dates.today')
      : date === yesterday
        ? t('dates.yesterday')
        : formatDay(date);

  const { key } = props.group;
  const name =
    props.by === 'day'
      ? dayLabel(key)
      : props.by === 'account'
        ? (accounts.get(key)?.name ?? '')
        : key === uncategorized
          ? t('transactions.uncategorized')
          : key === transfersGroup
            ? t('transactions.transfers')
            : (categories.get(key)?.name ?? '');

  return (
    <section aria-labelledby={headingId} className="pt-4">
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-1.5">
        <h2 id={headingId} className="min-w-0 text-label font-bold">
          {name}{' '}
          <span className="font-normal text-muted-foreground">
            · {t('transactions.count', { count: props.group.items.length })}
          </span>
        </h2>
        <span className="shrink-0 text-right text-label font-bold whitespace-nowrap tabular-nums">
          {props.group.totals
            .map((totals) => money(totals.net, totals.currency, { sign: 'always' }))
            .join(' · ')}
        </span>
      </div>
      <ul>
        {props.group.items.map((item) => {
          if (item.kind === 'transfer') {
            const [first] = item.shown as [Transaction];
            const { title, amounts } = transferText(item);
            const meta = props.by === 'day' ? t('transactions.transfer') : dayLabel(first.date);
            const note = item.shown.find((side) => side.note)?.note;
            return (
              <li key={item.key} className="border-b border-border last:border-b-0">
                <button type="button" onClick={() => props.onOpen(first)} className={rowButton}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-body font-semibold">
                      <ArrowLeftRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground"
                      />
                      <span className="truncate">{title}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-small text-muted-foreground">
                      {meta}
                      {note && ` · ${note}`}
                    </span>
                  </span>
                  <span className="min-w-28 shrink-0 text-right text-body font-semibold tabular-nums">
                    {amounts.map((amount) => (
                      <span key={amount} className="block">
                        {amount}
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            );
          }
          const { transaction } = item;
          const account = accounts.get(transaction.accountId);
          const category = transaction.categoryId
            ? categories.get(transaction.categoryId)
            : undefined;
          const meta =
            props.by === 'day'
              ? account?.name
              : props.by === 'account'
                ? dayLabel(transaction.date)
                : `${dayLabel(transaction.date)} · ${account?.name ?? ''}`;
          return (
            <li key={transaction.id} className="border-b border-border last:border-b-0">
              <button type="button" onClick={() => props.onOpen(transaction)} className={rowButton}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">
                    {transaction.payee}
                  </span>
                  <span className="mt-0.5 block truncate text-small text-muted-foreground">
                    {meta}
                    {transaction.note && ` · ${transaction.note}`}
                  </span>
                </span>
                {category && (
                  <span className="hidden rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground sm:inline">
                    {category.name}
                  </span>
                )}
                <span
                  className={cn(
                    'w-28 shrink-0 text-right text-body font-semibold tabular-nums',
                    transaction.amount > 0 && 'text-income',
                  )}
                >
                  {account && money(transaction.amount, account.currency, { sign: 'always' })}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const rowButton =
  '-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring';
