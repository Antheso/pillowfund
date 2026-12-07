import {
  groupTransactions,
  listItems,
  queryTransactions,
  type Account,
  type Category,
  type IsoDate,
  type Transaction,
  type YearMonth,
} from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useDayLabel } from '@/app/format';
import { Card } from '@/components/Card';
import { TransactionRow, TransferRow } from '@/components/transactions/TransactionRows';
import { useSettings } from '@/data/queries';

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
  const { mainCurrency, monthStartDay } = useSettings();
  const dayLabel = useDayLabel(props.today);
  const accounts = new Map(props.accounts.map((account) => [account.id, account]));
  const categories = new Map(props.categories.map((category) => [category.id, category]));

  const month = queryTransactions(props.transactions, { month: props.month, monthStartDay });
  const recent = listItems(month, props.transactions)
    .slice(0, maxItems)
    .flatMap((item) => (item.kind === 'transaction' ? [item.transaction] : item.shown));
  const days = groupTransactions(recent, 'day', {
    accounts: props.accounts,
    categories: props.categories,
    mainCurrency,
    all: props.transactions,
  });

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
      {days.map((day) => (
        <div key={day.key} className="mt-4">
          <h3 className="mb-1.5 text-small font-semibold text-muted-foreground">
            {dayLabel(day.key)}
          </h3>
          <ul>
            {day.items.map((item) => (
              <li
                key={item.kind === 'transfer' ? item.key : item.transaction.id}
                className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0"
              >
                {item.kind === 'transfer' ? (
                  <TransferRow item={item} accounts={accounts} meta={t('transactions.transfer')} />
                ) : (
                  <TransactionRow
                    transaction={item.transaction}
                    account={accounts.get(item.transaction.accountId)}
                    category={
                      item.transaction.categoryId
                        ? categories.get(item.transaction.categoryId)
                        : undefined
                    }
                    meta={accounts.get(item.transaction.accountId)?.name}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Card>
  );
}
