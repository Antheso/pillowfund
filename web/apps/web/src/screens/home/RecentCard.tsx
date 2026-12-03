import {
  monthOf,
  previousDay,
  type Account,
  type Category,
  type IsoDate,
  type Transaction,
  type YearMonth,
} from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFormatDay, useFormatMoney } from '@/app/format';
import { cn } from '@/lib/utils';
import { Card } from '@/components/Card';

const maxItems = 6;

/** The month's latest transactions, grouped by day, each in its own account's currency. */
export function RecentCard(props: {
  month: YearMonth;
  today: IsoDate;
  transactions: readonly Transaction[];
  accounts: readonly Account[];
  categories: readonly Category[];
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const formatDay = useFormatDay();
  const accounts = new Map(props.accounts.map((account) => [account.id, account]));
  const categories = new Map(props.categories.map((category) => [category.id, category]));

  const recent = props.transactions
    .filter((transaction) => monthOf(transaction.date) === props.month)
    .toSorted((a, b) => b.date.localeCompare(a.date))
    .slice(0, maxItems);

  const days = groupByDay(recent);
  const yesterday = previousDay(props.today);
  const dayLabel = (date: IsoDate) =>
    date === props.today
      ? t('dates.today')
      : date === yesterday
        ? t('dates.yesterday')
        : formatDay(date);

  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="text-title font-bold">{t('home.recent')}</h2>
        <Link
          to="/transactions"
          className="text-label text-link underline-offset-4 hover:text-link-hover"
        >
          {t('home.allTransactions')}
        </Link>
      </div>
      {recent.length === 0 && (
        <p className="mt-4 text-body text-muted-foreground">{t('home.noTransactions')}</p>
      )}
      {days.map(([date, items]) => (
        <div key={date} className="mt-4">
          <h3 className="mb-1.5 text-small font-semibold text-muted-foreground">
            {dayLabel(date)}
          </h3>
          <ul>
            {items.map((transaction) => {
              const account = accounts.get(transaction.accountId);
              const category = transaction.categoryId
                ? categories.get(transaction.categoryId)
                : undefined;
              return (
                <li
                  key={transaction.id}
                  className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-semibold">{transaction.payee}</p>
                    <p className="mt-0.5 truncate text-small text-muted-foreground">
                      {account?.name}
                    </p>
                  </div>
                  {category && (
                    <span className="hidden rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground sm:inline">
                      {category.name}
                    </span>
                  )}
                  <span
                    className={cn(
                      'shrink-0 text-right text-body font-semibold tabular-nums',
                      transaction.amount > 0 && 'text-income',
                    )}
                  >
                    {account && money(transaction.amount, account.currency, { sign: 'always' })}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </Card>
  );
}

/** Sorted transactions as `[date, transactions]` pairs, in the same order. */
function groupByDay(transactions: readonly Transaction[]): [IsoDate, Transaction[]][] {
  const days: [IsoDate, Transaction[]][] = [];
  for (const transaction of transactions) {
    const last = days.at(-1);
    if (last?.[0] === transaction.date) last[1].push(transaction);
    else days.push([transaction.date, [transaction]]);
  }
  return days;
}
