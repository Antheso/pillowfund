import {
  addMonths,
  groupings,
  groupTransactions,
  monthOf,
  previousDay,
  queryTransactions,
  toIsoDate,
  totalsByCurrency,
  uncategorized,
  type Account,
  type Category,
  type CurrencyTotals,
  type IsoDate,
  type Transaction,
  type TransactionGroup,
} from '@pillowfund/core';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatDay, useFormatMoney, useFormatMonthTitle } from '@/app/format';
import { Card } from '@/components/Card';
import { CategoryOptions } from '@/components/CategoryOptions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useCollection, useSettings } from '@/data/queries';
import { cn } from '@/lib/utils';
import { PageTitle } from '../PageTitle';
import { TransactionEditor } from './TransactionEditor';
import { useTransactionFilters } from './useTransactionFilters';

/**
 * Transactions (docs/mockups/Transactions.dc.html): one month, filtered and grouped, with a
 * summary bar for whatever is shown. A row opens the editor; "Add transaction" opens it empty.
 */
export function TransactionsScreen() {
  const { t } = useTranslation();
  const formatMonthTitle = useFormatMonthTitle();
  const settings = useSettings();
  const accounts = useCollection('accounts');
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const id = useId();

  const [today] = useState(() => toIsoDate(new Date()));
  const currentMonth = monthOf(today);
  const filters = useTransactionFilters(currentMonth);
  // Kept while the drawer animates closed, so its contents don't vanish mid-slide.
  const [editor, setEditor] = useState<{ open: boolean; transaction: Transaction | null }>({
    open: false,
    transaction: null,
  });

  const shown = queryTransactions(transactions, {
    month: filters.month,
    accountId: filters.accountId,
    categoryId: filters.categoryId,
    search: filters.search,
  });
  const options = { accounts, categories, mainCurrency: settings.mainCurrency };
  const groups = groupTransactions(shown, filters.group, options);
  const totals = totalsByCurrency(shown, accounts, settings.mainCurrency);
  const title = t('nav.transactions');

  return (
    <>
      <PageTitle page={title} />
      <div className="flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-page font-bold">{title}</h1>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('home.previousMonth')}
                onClick={() => filters.setMonth(addMonths(filters.month, -1))}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="min-w-36 text-center text-body font-semibold" aria-live="polite">
                {formatMonthTitle(filters.month, currentMonth)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('home.nextMonth')}
                onClick={() => filters.setMonth(addMonths(filters.month, 1))}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
          <Button onClick={() => setEditor({ open: true, transaction: null })}>
            {t('transactions.add')}
          </Button>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor={`${id}-search`} className="sr-only">
            {t('transactions.search')}
          </Label>
          <Input
            id={`${id}-search`}
            type="search"
            value={filters.search}
            onChange={(event) => filters.setSearch(event.target.value)}
            placeholder={t('transactions.searchPlaceholder')}
            className="min-w-0 flex-[1_1_15rem] bg-card"
          />
          <div className="flex items-center gap-2">
            <Label htmlFor={`${id}-account`} className="text-muted-foreground">
              {t('transactions.account')}
            </Label>
            <NativeSelect
              id={`${id}-account`}
              className="w-auto"
              value={filters.accountId ?? ''}
              onChange={(event) => filters.setAccount(event.target.value)}
            >
              <NativeSelectOption value="">{t('transactions.allAccounts')}</NativeSelectOption>
              {accounts
                .toSorted((a, b) => a.name.localeCompare(b.name))
                .map((account) => (
                  <NativeSelectOption key={account.id} value={account.id}>
                    {account.name}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor={`${id}-category`} className="text-muted-foreground">
              {t('transactions.category')}
            </Label>
            <NativeSelect
              id={`${id}-category`}
              className="w-auto"
              value={filters.categoryId ?? ''}
              onChange={(event) => filters.setCategory(event.target.value)}
            >
              <NativeSelectOption value="">{t('transactions.allCategories')}</NativeSelectOption>
              <NativeSelectOption value={uncategorized}>
                {t('transactions.uncategorized')}
              </NativeSelectOption>
              <CategoryOptions categories={categories} />
            </NativeSelect>
          </div>
          <GroupBySwitch value={filters.group} onChange={filters.setGroup} />
        </div>

        <SummaryBar totals={totals} count={shown.length} />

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
        defaultDate={filters.month === currentMonth ? today : `${filters.month}-01`}
      />
    </>
  );
}

/** Day, account or category, as pressed buttons in a group (the mockup's segmented control). */
function GroupBySwitch(props: {
  value: (typeof groupings)[number];
  onChange: (value: (typeof groupings)[number]) => void;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="flex items-center gap-0.5 rounded-lg bg-track p-1"
    >
      <span id={labelId} className="px-2 text-small text-muted-foreground">
        {t('transactions.groupBy')}
      </span>
      {groupings.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={props.value === value}
          onClick={() => props.onChange(value)}
          className={cn(
            'rounded-md px-3.5 py-2 text-label outline-none focus-visible:ring-3 focus-visible:ring-ring',
            props.value === value && 'bg-card font-semibold',
          )}
        >
          {t(`transactions.groupings.${value}`)}
        </button>
      ))}
    </div>
  );
}

/** In, out and net for what's shown: one line per currency, never added together. */
function SummaryBar(props: { totals: CurrencyTotals[]; count: number }) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  if (props.count === 0) return null;
  return (
    <Card className="flex flex-wrap items-end gap-x-8 gap-y-4 px-6 py-4">
      {props.totals.map((totals) => (
        // Phones: the currency pill on its own line, then In, Out and Net side by side.
        <dl
          key={totals.currency}
          className="grid grid-cols-3 gap-x-4 gap-y-2 sm:flex sm:items-end sm:gap-x-8"
        >
          {props.totals.length > 1 && (
            <div className="col-span-3 justify-self-start sm:self-end">
              <dt className="sr-only">{t('accountForm.currency')}</dt>
              <dd className="rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground">
                {totals.currency}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-small text-muted-foreground">{t('transactions.in')}</dt>
            <dd
              className={cn(
                'mt-0.5 text-body font-bold tabular-nums sm:text-title',
                totals.in > 0 && 'text-income',
              )}
            >
              {money(totals.in, totals.currency, { sign: 'always' })}
            </dd>
          </div>
          <div>
            <dt className="text-small text-muted-foreground">{t('transactions.out')}</dt>
            <dd className="mt-0.5 text-body font-bold tabular-nums sm:text-title">
              {money(Math.abs(totals.out), totals.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-small text-muted-foreground">{t('transactions.net')}</dt>
            <dd className="mt-0.5 text-body font-bold tabular-nums sm:text-title">
              {money(totals.net, totals.currency, { sign: 'always' })}
            </dd>
          </div>
        </dl>
      ))}
      <p className="ml-auto text-small text-muted-foreground">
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
          : (categories.get(key)?.name ?? '');

  return (
    <section aria-labelledby={headingId} className="pt-4">
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-1.5">
        <h2 id={headingId} className="min-w-0 text-label font-bold">
          {name}{' '}
          <span className="font-normal text-muted-foreground">
            · {t('transactions.count', { count: props.group.transactions.length })}
          </span>
        </h2>
        <span className="shrink-0 text-right text-label font-bold whitespace-nowrap tabular-nums">
          {props.group.totals
            .map((totals) => money(totals.net, totals.currency, { sign: 'always' }))
            .join(' · ')}
        </span>
      </div>
      <ul>
        {props.group.transactions.map((transaction) => {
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
              <button
                type="button"
                onClick={() => props.onOpen(transaction)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
              >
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
