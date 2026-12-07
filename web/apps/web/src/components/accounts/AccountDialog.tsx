import {
  accountProblems,
  accountTypes,
  amountInputText,
  currencies,
  editAccount,
  maxAccountNameLength,
  newAccount,
  parseMoney,
  toIsoDate,
  type Account,
  type AccountInput,
  type Currency,
} from '@pillowfund/core';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatCurrencyName } from '@/app/format';
import { useLocale } from '@/app/i18n';
import { Field } from '@/components/Field';
import { useFormErrors } from '@/components/useFormErrors';
import { useOpeningKey } from '@/components/useOpeningKey';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useCollection, useSettings, useWrite } from '@/data/queries';

/**
 * Adds an account (name, type, currency and today's balance), or edits `account`: the same
 * fields plus its starting date.
 */
export function AccountDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The account to edit; leave out to add one. */
  account?: Account | undefined;
  onAdded?: (account: Account) => void;
  /** The new account's currency, else the main one. */
  currency?: Currency | undefined;
}) {
  const { t } = useTranslation();
  const opening = useOpeningKey(props.open);
  const close = () => props.onOpenChange(false);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        closeLabel={t('nav.close')}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>
            {props.account ? t('accountForm.editTitle') : t('accountForm.title')}
          </DialogTitle>
          <DialogDescription>
            {props.account ? t('accountForm.editDescription') : t('accountForm.description')}
          </DialogDescription>
        </DialogHeader>
        <AccountForm
          key={opening}
          account={props.account}
          currency={props.currency}
          onCancel={close}
          onSaved={(account) => {
            close();
            if (!props.account) props.onAdded?.(account);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function AccountForm(props: {
  account: Account | undefined;
  currency: Currency | undefined;
  onCancel: () => void;
  onSaved: (account: Account) => void;
}) {
  const { t } = useTranslation();
  const formatCurrencyName = useFormatCurrencyName();
  const locale = useLocale();
  const settings = useSettings();
  const transactions = useCollection('transactions');
  const save = useWrite();
  const form = useFormErrors<'name' | 'balance' | 'date'>();
  const original = props.account;

  const [name, setName] = useState(original?.name ?? '');
  const [type, setType] = useState<Account['type']>(original?.type ?? 'checking');
  const [currency, setCurrency] = useState<Currency>(
    original?.currency ?? props.currency ?? settings.mainCurrency,
  );
  const [balance, setBalance] = useState(
    original ? amountInputText(original.openingBalance, locale) : '',
  );
  const [date, setDate] = useState(original?.openingDate ?? toIsoDate(new Date()));

  const currencyFixed =
    original !== undefined &&
    transactions.some((transaction) => transaction.accountId === original.id);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const openingBalance = balance.trim() === '' ? 0 : parseMoney(balance);
    const input: AccountInput = {
      name,
      type,
      currency,
      openingBalance: openingBalance ?? 0,
      openingDate: date,
    };
    const problems = accountProblems(input);
    const found = {
      ...(problems.name && { name: t('accountForm.nameRequired') }),
      ...(openingBalance === null && { balance: t('accountForm.balanceInvalid') }),
      ...(problems.openingDate && { date: t('accountForm.dateInvalid') }),
    };
    if (form.show(found, ['name', 'balance', 'date'])) return;
    const account = original ? editAccount(original, input) : newAccount(input);
    save.mutate({ save: { accounts: [account] } }, { onSuccess: () => props.onSaved(account) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field label={t('accountForm.name')} {...form.field('name')}>
        {(control) => (
          <Input
            {...control}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={maxAccountNameLength}
            autoComplete="off"
          />
        )}
      </Field>

      <Field label={t('accountForm.type')}>
        {(control) => (
          <NativeSelect
            {...control}
            value={type}
            onChange={(event) => {
              const chosen = accountTypes.find((value) => value === event.target.value);
              if (chosen) setType(chosen);
            }}
          >
            {accountTypes.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {t(`accountTypes.${value}`)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Field>

      <Field
        label={t('accountForm.currency')}
        hint={currencyFixed ? t('accountForm.currencyFixed') : undefined}
      >
        {(control) => (
          <NativeSelect
            {...control}
            value={currency}
            disabled={currencyFixed}
            onChange={(event) => {
              const chosen = currencies.find((value) => value === event.target.value);
              if (chosen) setCurrency(chosen);
            }}
          >
            {currencies.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {`${formatCurrencyName(value)} (${value})`}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Field>

      <Field
        label={original ? t('accountForm.startBalance') : t('accountForm.balance')}
        hint={original ? t('accountForm.startBalanceHint') : t('accountForm.balanceHint')}
        {...form.field('balance')}
      >
        {(control) => (
          <Input
            {...control}
            value={balance}
            onChange={(event) => setBalance(event.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            className="tabular-nums"
          />
        )}
      </Field>

      {original && (
        <Field
          label={t('accountForm.startDate')}
          hint={t('accountForm.startDateHint')}
          {...form.field('date')}
        >
          {(control) => (
            <Input
              {...control}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          )}
        </Field>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          {t('accountForm.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {original ? t('accountForm.saveEdit') : t('accountForm.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
