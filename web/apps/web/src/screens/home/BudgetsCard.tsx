import type { BudgetLine, Category, Currency } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFormatMoney } from '@/app/format';
import { Card } from '@/components/Card';
import { ProgressBar } from './ProgressBar';

export function BudgetsCard(props: {
  lines: readonly BudgetLine[];
  categories: readonly Category[];
  currency: Currency;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const whole = { wholeUnits: true } as const;
  const names = new Map(props.categories.map((category) => [category.id, category.name]));

  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="text-title font-bold">{t('home.budgets')}</h2>
        <Link
          to="/budgets"
          className="text-label text-link underline-offset-4 hover:text-link-hover"
        >
          {t('home.seeAllBudgets')}
        </Link>
      </div>
      {props.lines.length === 0 ? (
        <p className="mt-4 text-body text-muted-foreground">{t('home.noBudgets')}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {props.lines.map((line) => {
            const over = line.left < 0;
            return (
              <li key={line.categoryId}>
                <div className="flex justify-between text-body">
                  <span>{names.get(line.categoryId) ?? line.categoryId}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {t('budget.ofLimit', {
                      spent: money(line.spent, props.currency, whole),
                      limit: money(line.limit, props.currency, whole),
                    })}
                  </span>
                </div>
                <ProgressBar spent={line.spent} limit={line.limit} className="mt-2" />
                <p
                  className={
                    over
                      ? 'mt-1 text-small text-over-foreground tabular-nums'
                      : 'mt-1 text-small text-muted-foreground tabular-nums'
                  }
                >
                  {over
                    ? t('budget.over', { amount: money(-line.left, props.currency, whole) })
                    : t('budget.left', { amount: money(line.left, props.currency, whole) })}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
