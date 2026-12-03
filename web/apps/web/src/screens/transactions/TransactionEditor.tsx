import {
  amountInputText,
  editTransaction,
  guessCategory,
  isIsoDate,
  maxNoteLength,
  maxPayeeLength,
  newTransaction,
  parseMoney,
  leaveTransfer,
  pickAccount,
  transactionProblems,
  transferProblems,
  transferRecords,
  transferSides,
  type IsoDate,
  type Transaction,
  type TransactionInput,
  type TransferChanges,
  type TransferInput,
} from '@pillowfund/core';
import { useId, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/i18n';
import { useMediaQuery, wideScreen } from '@/app/media';
import { CategoryOptions } from '@/components/CategoryOptions';
import { Field } from '@/components/Field';
import { lastQuickAddAccount } from '@/components/quickAdd/lastAccount';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useCollection, useDeleteRecords, useSaveRecords, useSettings } from '@/data/queries';
import { cn } from '@/lib/utils';

type Direction = 'out' | 'in' | 'transfer';
type Errors = Partial<
  Record<'amount' | 'payee' | 'toAccount' | 'received' | 'date' | 'note', string>
>;

/** Most past payees offered as suggestions; plenty for typing, light for the page. */
const maxSuggestions = 300;

/**
 * Adds or edits one transaction, with every field and Delete. A drawer from the right on
 * wide screens; on phones it slides up and fills the screen, so the keyboard has room.
 */
export function TransactionEditor(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The transaction to edit, or `null` to add a new one. */
  transaction: Transaction | null;
  /** Date for a new transaction. */
  defaultDate: IsoDate;
}) {
  const { t } = useTranslation();
  const wide = useMediaQuery(wideScreen);
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        closeLabel={t('nav.close')}
        className={cn(
          'overflow-y-auto p-6',
          wide ? 'w-full sm:max-w-md' : 'data-[side=bottom]:h-dvh',
        )}
      >
        <SheetHeader className="p-0">
          <SheetTitle className="text-heading font-bold">
            {props.transaction ? t('editor.editTitle') : t('editor.addTitle')}
          </SheetTitle>
          <SheetDescription className="text-body">{t('editor.description')}</SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every opening starts from the transaction as saved. */}
        {props.open && (
          <EditorForm
            original={props.transaction}
            defaultDate={props.defaultDate}
            onDone={() => props.onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function EditorForm({
  original,
  defaultDate,
  onDone,
}: {
  original: Transaction | null;
  defaultDate: IsoDate;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const settings = useSettings();
  const allAccounts = useCollection('accounts');
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const save = useSaveRecords('transactions');
  const remove = useDeleteRecords('transactions');
  const id = useId();

  const sides = original?.transferId !== undefined ? transferSides(original, transactions) : null;
  const existing = sides
    ? [sides.from, sides.to].filter((side) => side !== undefined)
    : original
      ? [original]
      : [];
  const usedAccounts = new Set(existing.map((side) => side.accountId));

  // Archived accounts and categories aren't offered, except the ones this transaction uses.
  const accounts = allAccounts
    .filter((account) => !account.archived || usedAccounts.has(account.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const canTransfer = sides !== null || allAccounts.filter((a) => !a.archived).length >= 2;

  const [direction, setDirection] = useState<Direction>(
    sides ? 'transfer' : original && original.amount > 0 ? 'in' : 'out',
  );
  const [amountText, setAmountText] = useState(() => {
    const amount = sides?.from?.amount ?? original?.amount;
    return amount === undefined ? '' : amountInputText(Math.abs(amount), locale);
  });
  const [payee, setPayee] = useState(sides ? '' : (original?.payee ?? ''));
  // `undefined`: not chosen yet, so a new transaction gets a guess from its payee.
  const [chosenCategory, setChosenCategory] = useState<string | null | undefined>(
    original ? original.categoryId : undefined,
  );
  const [accountId, setAccountId] = useState(
    () =>
      sides?.from?.accountId ??
      original?.accountId ??
      pickAccount({
        accounts,
        transactions,
        mainCurrency: settings.mainCurrency,
        preferredId: lastQuickAddAccount(),
      })?.id ??
      '',
  );
  const [toAccountId, setToAccountId] = useState(
    () => sides?.to?.accountId ?? accounts.find((other) => other.id !== accountId)?.id ?? '',
  );
  const [receivedText, setReceivedText] = useState(
    sides?.to ? amountInputText(sides.to.amount, locale) : '',
  );
  const [date, setDate] = useState<string>(original?.date ?? defaultDate);
  const [note, setNote] = useState(original?.note ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const transfer = direction === 'transfer';
  const account = accounts.find((candidate) => candidate.id === accountId);
  const toAccount = accounts.find((candidate) => candidate.id === toAccountId);
  const differentCurrencies =
    account !== undefined && toAccount !== undefined && account.currency !== toAccount.currency;
  const kind = direction === 'in' ? 'income' : 'expense';
  const choices = categories.filter(
    (category) =>
      category.kind === kind && (!category.archived || category.id === original?.categoryId),
  );
  const categoryId =
    chosenCategory === undefined
      ? guessCategory({ payee, amount: direction === 'in' ? 1 : -1, categories, transactions })
      : choices.some((category) => category.id === chosenCategory)
        ? chosenCategory
        : null;

  const payees = pastPayees(transactions);

  const apply = (changes: TransferChanges) => {
    save.mutate(changes.save, {
      onSuccess: () => {
        if (changes.remove.length > 0) remove.mutate(changes.remove, { onSuccess: onDone });
        else onDone();
      },
    });
  };

  const showErrors = (found: Errors, order: readonly (keyof Errors)[]) => {
    setErrors(found);
    const first = order.find((field) => found[field]);
    // Move focus to the first field to fix, so keyboard and screen reader users land on it.
    if (first) document.getElementById(`${id}-${first}`)?.focus();
    return first !== undefined;
  };

  const amountError = (text: string, required: string) =>
    text.trim() === '' ? required : t('editor.amountInvalid');

  const submitTransfer = () => {
    const sent = amountText.trim() === '' ? null : parseMoney(amountText);
    const received = receivedText.trim() === '' ? null : parseMoney(receivedText);
    const input: TransferInput = {
      fromAccountId: accountId,
      toAccountId,
      amount: sent === null ? 0 : Math.abs(sent),
      received: received === null ? null : Math.abs(received),
      date: isIsoDate(date) ? date : '',
      note,
    };
    const problems = transferProblems(input, allAccounts);
    const found: Errors = {
      ...(problems.toAccountId && { toAccount: t('editor.sameAccount') }),
      ...(problems.amount && { amount: amountError(amountText, t('editor.amountRequired')) }),
      ...(problems.received && {
        received: amountError(receivedText, t('editor.receivedRequired')),
      }),
      ...(problems.date && { date: t('editor.dateInvalid') }),
      ...(problems.note && { note: t('editor.noteTooLong') }),
    };
    if (showErrors(found, ['toAccount', 'amount', 'received', 'date', 'note'])) return;
    if (problems.fromAccountId) return;
    apply(transferRecords(input, allAccounts, existing));
  };

  const submitTransaction = () => {
    const cents = amountText.trim() === '' ? null : parseMoney(amountText);
    const amount = cents === null ? 0 : direction === 'in' ? Math.abs(cents) : -Math.abs(cents);
    const input: TransactionInput = {
      accountId,
      date: isIsoDate(date) ? date : '',
      amount,
      payee,
      categoryId,
      note,
    };
    const problems = transactionProblems(input);
    const found: Errors = {
      ...(problems.amount && { amount: amountError(amountText, t('editor.amountRequired')) }),
      ...(problems.payee && { payee: t('editor.payeeRequired') }),
      ...(problems.date && { date: t('editor.dateInvalid') }),
      ...(problems.note && { note: t('editor.noteTooLong') }),
    };
    if (showErrors(found, ['amount', 'payee', 'date', 'note'])) return;
    if (problems.accountId) return; // No account to pick: the select shows that already.
    if (sides && original) apply(leaveTransfer(original, existing, input));
    else {
      const record = original ? editTransaction(original, input) : newTransaction(input);
      apply({ save: [record], remove: [] });
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (transfer) submitTransfer();
    else submitTransaction();
  };

  const describedBy = (field: keyof Errors, hint = false) =>
    errors[field] ? `${id}-${field}-error` : hint ? `${id}-${field}-hint` : undefined;

  const accountOptions = accounts.map((candidate) => (
    <NativeSelectOption key={candidate.id} value={candidate.id}>
      {candidate.name}
    </NativeSelectOption>
  ));

  const amountField = (
    <Field
      id={`${id}-amount`}
      label={account ? `${t('editor.amount')} (${account.currency})` : t('editor.amount')}
      error={errors.amount}
    >
      <Input
        id={`${id}-amount`}
        value={amountText}
        onChange={(event) => setAmountText(event.target.value)}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        className="tabular-nums"
        // A new transaction starts with the amount; an edit opens on what was saved.
        autoFocus={!original}
        aria-invalid={errors.amount ? true : undefined}
        aria-describedby={describedBy('amount')}
      />
    </Field>
  );

  const accountField = (
    <Field id={`${id}-account`} label={transfer ? t('editor.fromAccount') : t('editor.account')}>
      <NativeSelect
        id={`${id}-account`}
        value={accountId}
        onChange={(event) => setAccountId(event.target.value)}
      >
        {accountOptions}
      </NativeSelect>
    </Field>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <div>
        <RadioGroup
          aria-label={t('editor.direction')}
          aria-describedby={canTransfer ? undefined : `${id}-direction-hint`}
          value={direction}
          onValueChange={(value) =>
            setDirection(value === 'in' || value === 'transfer' ? value : 'out')
          }
          className="flex flex-wrap gap-x-6 gap-y-3"
        >
          {(['out', 'in', 'transfer'] as const).map((value) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem
                id={`${id}-${value}`}
                value={value}
                disabled={value === 'transfer' && !canTransfer}
              />
              <label
                htmlFor={`${id}-${value}`}
                className={cn(
                  'text-body',
                  value === 'transfer' && !canTransfer && 'text-muted-foreground',
                )}
              >
                {t(`editor.${value}`)}
              </label>
            </div>
          ))}
        </RadioGroup>
        {!canTransfer && (
          <p id={`${id}-direction-hint`} className="mt-2 text-small text-muted-foreground">
            {t('editor.transferNeedsAccounts')}
          </p>
        )}
      </div>

      {transfer ? (
        <>
          {accountField}
          <Field id={`${id}-toAccount`} label={t('editor.toAccount')} error={errors.toAccount}>
            <NativeSelect
              id={`${id}-toAccount`}
              value={toAccountId}
              onChange={(event) => setToAccountId(event.target.value)}
              aria-invalid={errors.toAccount ? true : undefined}
              aria-describedby={describedBy('toAccount')}
            >
              {accountOptions}
            </NativeSelect>
          </Field>
          {amountField}
          {differentCurrencies && (
            <Field
              id={`${id}-received`}
              label={`${t('editor.received')} (${toAccount.currency})`}
              error={errors.received}
            >
              <Input
                id={`${id}-received`}
                value={receivedText}
                onChange={(event) => setReceivedText(event.target.value)}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                className="tabular-nums"
                aria-invalid={errors.received ? true : undefined}
                aria-describedby={describedBy('received')}
              />
            </Field>
          )}
        </>
      ) : (
        <>
          {amountField}
          <Field id={`${id}-payee`} label={t('editor.payee')} error={errors.payee}>
            <Input
              id={`${id}-payee`}
              value={payee}
              onChange={(event) => setPayee(event.target.value)}
              list={`${id}-payees`}
              maxLength={maxPayeeLength}
              autoComplete="off"
              aria-invalid={errors.payee ? true : undefined}
              aria-describedby={describedBy('payee')}
            />
            <datalist id={`${id}-payees`}>
              {payees.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field id={`${id}-category`} label={t('editor.category')}>
            <NativeSelect
              id={`${id}-category`}
              value={categoryId ?? ''}
              onChange={(event) => setChosenCategory(event.target.value || null)}
            >
              <CategoryOptions categories={choices} noneLabel={t('editor.uncategorized')} />
            </NativeSelect>
          </Field>
          {accountField}
        </>
      )}

      <Field id={`${id}-date`} label={t('editor.date')} error={errors.date}>
        <Input
          id={`${id}-date`}
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={describedBy('date')}
        />
      </Field>

      <Field
        id={`${id}-note`}
        label={t('editor.note')}
        hint={t('editor.noteHint')}
        error={errors.note}
      >
        <Input
          id={`${id}-note`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={maxNoteLength}
          autoComplete="off"
          aria-invalid={errors.note ? true : undefined}
          aria-describedby={describedBy('note', true)}
        />
      </Field>

      <div className="sticky -bottom-6 -mx-6 -mb-6 border-t border-border bg-popover px-6 py-4">
        {confirmingDelete && original ? (
          <div
            role="group"
            aria-labelledby={`${id}-delete-question`}
            className="flex flex-col gap-3 rounded-lg border border-destructive/40 p-4"
          >
            <p id={`${id}-delete-question`} className="text-body">
              {sides ? t('editor.deleteTransferConfirm') : t('editor.deleteConfirm')}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(
                    existing.map((side) => side.id),
                    { onSuccess: onDone },
                  )
                }
              >
                {t('editor.deleteYes')}
              </Button>
              {/* Focus lands on the safe choice. */}
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => setConfirmingDelete(false)}
              >
                {t('editor.deleteNo')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={save.isPending || remove.isPending}>
              {original ? t('editor.save') : t('editor.add')}
            </Button>
            <Button type="button" variant="outline" onClick={onDone}>
              {t('editor.cancel')}
            </Button>
            {original && (
              <Button
                type="button"
                variant="ghost"
                className="ml-auto"
                onClick={() => setConfirmingDelete(true)}
              >
                {t('editor.delete')}
              </Button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

/** Distinct payees, most recently used first, for the payee suggestions. */
function pastPayees(transactions: readonly Transaction[]): string[] {
  const latest = new Map<string, { name: string; date: IsoDate }>();
  for (const transaction of transactions) {
    const key = transaction.payee.trim().toLowerCase();
    const seen = latest.get(key);
    if (key !== '' && (!seen || transaction.date > seen.date)) {
      latest.set(key, { name: transaction.payee.trim(), date: transaction.date });
    }
  }
  return [...latest.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, maxSuggestions)
    .map((entry) => entry.name);
}
