import {
  chooseCategory,
  linkTransfer,
  intlLocales,
  maxPayeeLength,
  renamePayee,
  supportedCurrency,
  type Account,
  type NamedDraft,
} from '@pillowfund/core';
import { ArrowLeftRight } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney, useFormatShortDate } from '@/app/format';
import { useLocale } from '@/app/i18n';
import { CategoryOptions } from '@/components/CategoryOptions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { useCollection } from '@/data/queries';
import { cn } from '@/lib/utils';
import { ReviewFilterBar } from './ReviewFilterBar';
import { filterCounts, filterRows, needsCategory, type ReviewFilter } from './reviewFilter';
import type { WizardState } from './wizardState';

const pageSize = 100;

/**
 * Step 3: what's new, what's skipped and why, with a tick, a payee and a category per row.
 * Renaming a payee or choosing a category carries over to rows with the same bank text.
 */
export function ReviewStep(props: {
  formId: string;
  state: Extract<WizardState, { step: 'review' }>;
  account: Account;
  onChange: (drafts: NamedDraft[]) => void;
  onUseStartingPoint: (use: boolean) => void;
  onImport: () => void;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const locale = useLocale();
  const shortDate = useFormatShortDate();
  const [shown, setShown] = useState(pageSize);
  const transferId = useId();
  const balanceId = useId();
  const [view, setView] = useState<{ filter: ReviewFilter; rows: number[] }>({
    filter: 'all',
    rows: [],
  });
  const categories = useCollection('categories').filter((category) => !category.archived);
  const accounts = new Map(useCollection('accounts').map((account) => [account.id, account]));
  const transactions = new Map(
    useCollection('transactions').map((transaction) => [transaction.id, transaction]),
  );
  const { drafts, read, startingPoint } = props.state;

  const count = (test: (draft: NamedDraft) => boolean) => drafts.filter(test).length;
  const summary = (
    [
      ['new', count((draft) => draft.reason === undefined)],
      [
        'duplicates',
        count((draft) => draft.reason === 'duplicate' || draft.reason === 'addedByHand'),
      ],
      [
        'otherCurrency',
        count(
          (draft) => draft.reason === 'otherCurrency' || draft.reason === 'unsupportedCurrency',
        ),
      ],
      ['invalid', read.invalidRows.length],
      ['transfers', count((draft) => draft.include && draft.transfer?.link === true)],
      ['needCategory', count(needsCategory)],
    ] as const
  ).filter(([, total]) => total > 0);

  // The rows a filter shows are fixed when it's picked, so a row doesn't vanish while it's being
  // filled in (or when a rename changes its neighbours); "Refresh list" picks it again.
  const pick = (filter: ReviewFilter) => {
    setView({ filter, rows: filter === 'all' ? [] : filterRows(drafts, filter) });
    setShown(pageSize);
  };
  const rows = view.filter === 'all' ? drafts.map((_, index) => index) : view.rows;
  const live = view.filter === 'all' ? rows : filterRows(drafts, view.filter);
  const stale = live.length !== rows.length || live.some((row, at) => row !== rows[at]);

  const amountText = (draft: NamedDraft) => {
    const code = draft.row.currency === '' ? props.account.currency : draft.row.currency;
    const currency = supportedCurrency(code);
    if (currency) return money(draft.row.amount, currency, { sign: 'always' });
    // A currency Pillowfund doesn't support yet, shown only to explain the skip.
    return new Intl.NumberFormat(intlLocales[locale], {
      style: 'currency',
      currency: /^[A-Z]{3}$/.test(code) ? code : 'XXX',
      signDisplay: 'always',
    }).format(draft.row.amount / 100);
  };

  const reasonText = (draft: NamedDraft) => {
    const currency = draft.row.currency;
    switch (draft.reason) {
      case undefined:
        return null;
      case 'otherCurrency':
      case 'unsupportedCurrency':
        return t(`import.review.reasons.${draft.reason}`, { currency });
      default:
        return t(`import.review.reasons.${draft.reason}`);
    }
  };

  /** "Transfer to Savings" or "Could be a transfer to Savings", and the other side's amount. */
  const transferLabel = (draft: NamedDraft) => {
    const other = draft.transfer && transactions.get(draft.transfer.transactionId);
    const otherAccount = other && accounts.get(other.accountId);
    if (!draft.transfer || !other || !otherAccount) return null;
    const account = { account: otherAccount.name };
    const to = draft.row.amount < 0;
    return {
      text: draft.transfer.link
        ? t(to ? 'import.review.transferTo' : 'import.review.transferFrom', account)
        : t(to ? 'import.review.maybeTransferTo' : 'import.review.maybeTransferFrom', account),
      amount: money(other.amount, otherAccount.currency, { sign: 'always' }),
    };
  };

  const toggle = (index: number) =>
    props.onChange(
      drafts.map((draft, at) => (at === index ? { ...draft, include: !draft.include } : draft)),
    );

  return (
    <form
      id={props.formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        props.onImport();
      }}
      className="flex flex-col gap-4"
    >
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-body font-semibold">
        {summary.map(([key, total]) => {
          const line = t(`import.review.${key}`, { count: total });
          return (
            <li key={key}>
              {key === 'needCategory' ? (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-body font-semibold text-link underline"
                  onClick={() => pick('needCategory')}
                >
                  {line}
                </Button>
              ) : (
                line
              )}
            </li>
          );
        })}
      </ul>

      {startingPoint && (
        <div className="flex flex-col gap-2 rounded-md border border-border p-4">
          <p id={`${balanceId}-balance`} className="text-body">
            {t('import.review.fileBalance', {
              date: shortDate(startingPoint.date),
              amount: money(startingPoint.balance, props.account.currency),
            })}
          </p>
          <label className="flex items-start gap-3 text-body">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-primary"
              checked={props.state.useStartingPoint}
              onChange={(event) => props.onUseStartingPoint(event.target.checked)}
              aria-describedby={`${balanceId}-balance ${balanceId}-balance-hint`}
            />
            {t('import.review.useFileBalance', { account: props.account.name })}
          </label>
          <p id={`${balanceId}-balance-hint`} className="text-small text-muted-foreground">
            {t('import.review.fileBalanceHint')}
          </p>
        </div>
      )}

      <ReviewFilterBar
        filter={view.filter}
        counts={filterCounts(drafts)}
        categories={categories}
        stale={stale}
        onPick={pick}
      />

      {rows.length === 0 && (
        <p className="text-body text-muted-foreground">{t('import.review.filter.empty')}</p>
      )}

      <ul className="divide-y divide-border rounded-md border border-border empty:hidden">
        {rows.slice(0, shown).map((index) => {
          const draft = drafts[index];
          if (!draft) return null;
          const reason = reasonText(draft);
          const date = shortDate(draft.row.date);
          const amount = amountText(draft);
          const payee = draft.payee.trim() || draft.resolvedPayee;
          const kind = draft.row.amount > 0 ? 'income' : 'expense';
          const linked = draft.transfer?.link === true;
          const transferText = transferLabel(draft);
          return (
            <li
              key={draft.importHash}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 px-3 py-3"
            >
              <input
                type="checkbox"
                className="mt-3 size-5 accent-primary"
                checked={draft.include}
                disabled={draft.reason === 'unsupportedCurrency'}
                onChange={() => toggle(index)}
                aria-label={t('import.review.include', { payee, date })}
              />
              <div className="flex min-w-0 flex-col gap-2">
                {!linked && (
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                    <Input
                      value={draft.payee}
                      maxLength={maxPayeeLength}
                      autoComplete="off"
                      className="sm:flex-1"
                      aria-label={t('import.review.payeeLabel', { date, amount })}
                      onChange={(event) =>
                        props.onChange(renamePayee(drafts, index, event.target.value))
                      }
                    />
                    <NativeSelect
                      value={draft.categoryId ?? ''}
                      className="sm:w-52"
                      aria-label={t('import.review.categoryLabel', { payee })}
                      onChange={(event) =>
                        props.onChange(chooseCategory(drafts, index, event.target.value || null))
                      }
                    >
                      <CategoryOptions
                        categories={categories.filter((category) => category.kind === kind)}
                        noneLabel={t('import.review.pickCategory')}
                      />
                    </NativeSelect>
                  </div>
                )}
                {/* Stays in the same place when linked or not, so the button keeps focus. */}
                {transferText && (
                  <div
                    className={cn(
                      'flex gap-x-3 gap-y-1',
                      linked
                        ? 'mt-2.5 flex-col items-start text-body'
                        : 'flex-wrap items-baseline text-small text-muted-foreground',
                    )}
                  >
                    <p id={`${transferId}-${index}`} className="flex items-start gap-2">
                      {linked && (
                        <ArrowLeftRight aria-hidden className="mt-1 size-4 shrink-0 text-link" />
                      )}
                      <span>
                        {transferText.text}{' '}
                        {/* Kept on one line: browsers may break after the minus sign. */}
                        <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                          {transferText.amount}
                        </span>
                      </span>
                    </p>
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto p-0 text-small text-link"
                      aria-describedby={`${transferId}-${index}`}
                      onClick={() => props.onChange(linkTransfer(drafts, index, !linked))}
                    >
                      {t(linked ? 'import.review.unlink' : 'import.review.link')}
                    </Button>
                  </div>
                )}
              </div>
              <span className="mt-2.5 text-body whitespace-nowrap tabular-nums">{amount}</span>
              <p className="col-start-2 text-small text-muted-foreground">
                {reason ? `${date} · ${reason}` : date}
              </p>
            </li>
          );
        })}
      </ul>

      {rows.length > shown && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setShown((current) => current + pageSize)}
        >
          {t('import.review.more', { count: rows.length - shown })}
        </Button>
      )}

      <p className="text-small text-muted-foreground">{t('import.review.hint')}</p>
    </form>
  );
}
