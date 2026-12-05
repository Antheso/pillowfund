import { intlLocales, supportedCurrency, type Account, type ImportDraft } from '@pillowfund/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney, useFormatShortDate } from '@/app/format';
import { useLocale } from '@/app/i18n';
import { Button } from '@/components/ui/button';
import type { WizardState } from './wizardState';

const pageSize = 100;

/** Step 3: what's new, what's skipped and why, with a tick per row. */
export function ReviewStep(props: {
  formId: string;
  state: Extract<WizardState, { step: 'review' }>;
  account: Account;
  onChange: (drafts: ImportDraft[]) => void;
  onImport: () => void;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const locale = useLocale();
  const shortDate = useFormatShortDate();
  const [shown, setShown] = useState(pageSize);
  const { drafts, read } = props.state;

  const count = (test: (draft: ImportDraft) => boolean) => drafts.filter(test).length;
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
    ] as const
  )
    .filter(([, total]) => total > 0)
    .map(([key, total]) => t(`import.review.${key}`, { count: total }));

  const amountText = (draft: ImportDraft) => {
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

  const reasonText = (draft: ImportDraft) => {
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
        {summary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <ul className="divide-y divide-border rounded-md border border-border">
        {drafts.slice(0, shown).map((draft, index) => {
          const reason = reasonText(draft);
          const date = shortDate(draft.row.date);
          return (
            <li key={draft.importHash} className="flex items-center gap-3 px-3 py-2.5">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={draft.include}
                disabled={draft.reason === 'unsupportedCurrency'}
                onChange={() => toggle(index)}
                aria-label={t('import.review.include', { payee: draft.row.text, date })}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-semibold">{draft.row.text}</p>
                <p className="text-small text-muted-foreground">
                  {reason ? `${date} · ${reason}` : date}
                </p>
              </div>
              <span className="text-body whitespace-nowrap tabular-nums">{amountText(draft)}</span>
            </li>
          );
        })}
      </ul>

      {drafts.length > shown && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setShown((current) => current + pageSize)}
        >
          {t('import.review.more', { count: drafts.length - shown })}
        </Button>
      )}
    </form>
  );
}
