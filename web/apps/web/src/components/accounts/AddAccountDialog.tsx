import {
  accountProblems,
  accountTypes,
  currencies,
  maxAccountNameLength,
  newAccount,
  parseMoney,
  toIsoDate,
  type Account,
  type AccountInput,
  type Currency,
} from '@pillowfund/core';
import { useId, useState, type SubmitEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatCurrencyName } from '@/app/format';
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
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useSaveRecords, useSettings } from '@/data/queries';

type Errors = { name?: string; balance?: string };

/** Adds an account: name, type, currency (the main one by default) and today's balance. */
export function AddAccountDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded?: (account: Account) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent closeLabel={t('nav.close')}>
        <DialogHeader>
          <DialogTitle>{t('accountForm.title')}</DialogTitle>
          <DialogDescription>{t('accountForm.description')}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every opening starts with an empty form. */}
        {props.open && (
          <AccountForm
            onCancel={() => props.onOpenChange(false)}
            onAdded={(account) => {
              props.onOpenChange(false);
              props.onAdded?.(account);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AccountForm(props: { onCancel: () => void; onAdded: (account: Account) => void }) {
  const { t } = useTranslation();
  const formatCurrencyName = useFormatCurrencyName();
  const settings = useSettings();
  const save = useSaveRecords('accounts');
  const id = useId();

  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('checking');
  const [currency, setCurrency] = useState<Currency>(settings.mainCurrency);
  const [balance, setBalance] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const openingBalance = balance.trim() === '' ? 0 : parseMoney(balance);
    const input: AccountInput = {
      name,
      type,
      currency,
      openingBalance: openingBalance ?? 0,
      openingDate: toIsoDate(new Date()),
    };
    const problems = accountProblems(input);
    const found: Errors = {
      ...(problems.name && { name: t('accountForm.nameRequired') }),
      ...(openingBalance === null && { balance: t('accountForm.balanceInvalid') }),
    };
    setErrors(found);
    if (found.name || found.balance) {
      // Move focus to the first field to fix, so keyboard and screen reader users land on it.
      const first = found.name ? `${id}-name` : `${id}-balance`;
      document.getElementById(first)?.focus();
      return;
    }
    const account = newAccount(input);
    save.mutate([account], { onSuccess: () => props.onAdded(account) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <Field id={`${id}-name`} label={t('accountForm.name')} error={errors.name}>
        <Input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={maxAccountNameLength}
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${id}-name-error` : undefined}
        />
      </Field>

      <Field id={`${id}-type`} label={t('accountForm.type')}>
        <NativeSelect
          id={`${id}-type`}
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
      </Field>

      <Field id={`${id}-currency`} label={t('accountForm.currency')}>
        <NativeSelect
          id={`${id}-currency`}
          value={currency}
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
      </Field>

      <Field
        id={`${id}-balance`}
        label={t('accountForm.balance')}
        hint={t('accountForm.balanceHint')}
        error={errors.balance}
      >
        <Input
          id={`${id}-balance`}
          value={balance}
          onChange={(event) => setBalance(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          className="tabular-nums"
          aria-invalid={errors.balance ? true : undefined}
          aria-describedby={`${id}-balance-${errors.balance ? 'error' : 'hint'}`}
        />
      </Field>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          {t('accountForm.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {t('accountForm.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A label, the control, and a hint or an error below it (linked by `aria-describedby`). */
function Field(props: {
  id: string;
  label: string;
  hint?: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.children}
      {props.error ? (
        <p id={`${props.id}-error`} className="text-small text-over-foreground">
          {props.error}
        </p>
      ) : (
        props.hint && (
          <p id={`${props.id}-hint`} className="text-small text-muted-foreground">
            {props.hint}
          </p>
        )
      )}
    </div>
  );
}
