import {
  accountProblems,
  accountTypes,
  currencies,
  editAccount,
  maxAccountNameLength,
  newAccount,
  readAmount,
  toIsoDate,
  type Account,
  type AccountInput,
  type Currency,
} from '@pillowfund/core';
import { useId, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatAmountInput, useFormatCurrencyName } from '@/app/format';
import { Field } from '@/components/Field';
import { MoneyField } from '@/components/MoneyField';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import type { FocusFallback } from '@/components/useReturnFocus';
import { useFormErrors } from '@/components/useFormErrors';
import { useOpeningKey } from '@/components/useOpeningKey';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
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
  /** Where focus goes on close if what opened it is gone. */
  focusFallback?: FocusFallback | undefined;
}) {
  const { t } = useTranslation();
  const opening = useOpeningKey(props.open);
  const formId = useId();
  const save = useWrite();
  const close = () => props.onOpenChange(false);
  const editing = props.account !== undefined;
  return (
    <ResponsiveDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      focusFallback={props.focusFallback}
      wide="dialog"
      title={editing ? t('accountForm.editTitle') : t('accountForm.title')}
      description={editing ? t('accountForm.editDescription') : t('accountForm.description')}
      footer={
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close}>
            {t('accountForm.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={save.isPending}>
            {editing ? t('accountForm.saveEdit') : t('accountForm.save')}
          </Button>
        </DialogFooter>
      }
    >
      <AccountForm
        key={opening}
        id={formId}
        account={props.account}
        currency={props.currency}
        onSave={(account) =>
          save.mutate(
            { save: { accounts: [account] } },
            {
              onSuccess: () => {
                close();
                if (!editing) props.onAdded?.(account);
              },
            },
          )
        }
      />
    </ResponsiveDialog>
  );
}

function AccountForm(props: {
  id: string;
  account: Account | undefined;
  currency: Currency | undefined;
  onSave: (account: Account) => void;
}) {
  const { t } = useTranslation();
  const formatCurrencyName = useFormatCurrencyName();
  const formatAmountInput = useFormatAmountInput();
  const settings = useSettings();
  const transactions = useCollection('transactions');
  const form = useFormErrors<'name' | 'balance' | 'date'>();
  const original = props.account;

  const [name, setName] = useState(original?.name ?? '');
  const [type, setType] = useState<Account['type']>(original?.type ?? 'checking');
  const [currency, setCurrency] = useState<Currency>(
    original?.currency ?? props.currency ?? settings.mainCurrency,
  );
  const [balance, setBalance] = useState(formatAmountInput(original?.openingBalance ?? null));
  const [date, setDate] = useState(original?.openingDate ?? toIsoDate(new Date()));

  const currencyFixed =
    original !== undefined &&
    transactions.some((transaction) => transaction.accountId === original.id);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reading = readAmount(balance);
    const input: AccountInput = {
      name,
      type,
      currency,
      // An empty balance is an account with nothing in it yet.
      openingBalance: reading.kind === 'amount' ? reading.cents : 0,
      openingDate: date,
    };
    const problems = accountProblems(input);
    const found = {
      ...(problems.name && { name: t('accountForm.nameRequired') }),
      ...(reading.kind === 'invalid' && { balance: t('accountForm.balanceInvalid') }),
      ...(problems.openingDate && { date: t('accountForm.dateInvalid') }),
    };
    if (form.show(found, ['name', 'balance', 'date'])) return;
    props.onSave(original ? editAccount(original, input) : newAccount(input));
  };

  return (
    <form id={props.id} onSubmit={submit} noValidate className="flex flex-col gap-5">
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

      <MoneyField
        label={original ? t('accountForm.startBalance') : t('accountForm.balance')}
        hint={original ? t('accountForm.startBalanceHint') : t('accountForm.balanceHint')}
        value={balance}
        onChange={setBalance}
        {...form.field('balance')}
      />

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
    </form>
  );
}
