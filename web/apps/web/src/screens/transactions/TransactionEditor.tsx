import {
  amountInputText,
  editedRecords,
  editorChanges,
  editorStart,
  isIsoDate,
  maxNoteLength,
  maxPayeeLength,
  parseMoney,
  pickAccount,
  switchDirection,
  transactionProblems,
  transferProblems,
  type EditDirection,
  type EditorSave,
  type IsoDate,
  type Transaction,
  type TransactionInput,
  type TransferInput,
} from '@pillowfund/core';
import { useId, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/i18n';
import { CategoryOptions } from '@/components/CategoryOptions';
import { Field } from '@/components/Field';
import { lastQuickAddAccount } from '@/components/quickAdd/lastAccount';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import { useToast } from '@/components/toast/toastContext';
import { useFormErrors } from '@/components/useFormErrors';
import { useOpeningKey } from '@/components/useOpeningKey';
import {
  useCategoryGuesser,
  useCollection,
  useRecordWriter,
  useSettings,
  useWrite,
} from '@/data/queries';
import { cn } from '@/lib/utils';

type FieldName = 'amount' | 'payee' | 'toAccount' | 'received' | 'date' | 'note';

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
  const opening = useOpeningKey(props.open);
  return <EditorForm key={opening} {...props} />;
}

function EditorForm({
  open,
  onOpenChange,
  transaction: original,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: Transaction | null;
  defaultDate: IsoDate;
}) {
  const { t } = useTranslation();
  const writer = useRecordWriter();
  const toast = useToast();
  const onDone = () => onOpenChange(false);
  const locale = useLocale();
  const settings = useSettings();
  const allAccounts = useCollection('accounts');
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const guessCategory = useCategoryGuesser();
  const saving = useWrite();
  const deleting = useWrite();
  const id = useId();
  const formId = `${id}-form`;

  const isTransfer = original?.transferId !== undefined;
  const existing = editedRecords(original, transactions);
  const usedAccounts = new Set(existing.map((side) => side.accountId));

  // Archived accounts and categories aren't offered, except the ones this transaction uses.
  const accounts = allAccounts
    .filter((account) => !account.archived || usedAccounts.has(account.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const context = { transactions, accounts };
  const canTransfer = isTransfer || allAccounts.filter((a) => !a.archived).length >= 2;

  const [start] = useState(() =>
    editorStart(original, context, {
      accountId: () =>
        pickAccount({
          accounts,
          transactions,
          mainCurrency: settings.mainCurrency,
          preferredId: lastQuickAddAccount(),
        })?.id ?? '',
      date: defaultDate,
    }),
  );
  const inputText = (cents: number | null) =>
    cents === null ? '' : amountInputText(cents, locale);
  const [direction, setDirection] = useState<EditDirection>(start.direction);
  const [amountText, setAmountText] = useState(inputText(start.amount));
  const [payee, setPayee] = useState(start.payee);
  const [chosenCategory, setChosenCategory] = useState(start.categoryId);
  const [accountId, setAccountId] = useState(start.accountId);
  const [toAccountId, setToAccountId] = useState(start.toAccountId);
  const [receivedText, setReceivedText] = useState(inputText(start.received));
  const [date, setDate] = useState<string>(start.date);
  const [note, setNote] = useState(start.note);
  const form = useFormErrors<FieldName>();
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
      ? guessCategory({ payee, kind })
      : choices.some((category) => category.id === chosenCategory)
        ? chosenCategory
        : null;

  const payees = pastPayees(transactions);

  const apply = (save: EditorSave) => {
    saving.mutate(editorChanges(original, context, save), {
      onSuccess: onDone,
    });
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
    const found = {
      ...(problems.toAccountId && { toAccount: t('editor.sameAccount') }),
      ...(problems.amount && { amount: amountError(amountText, t('editor.amountRequired')) }),
      ...(problems.received && {
        received: amountError(receivedText, t('editor.receivedRequired')),
      }),
      ...(problems.date && { date: t('editor.dateInvalid') }),
      ...(problems.note && { note: t('editor.noteTooLong') }),
    };
    if (form.show(found, ['toAccount', 'amount', 'received', 'date', 'note'])) return;
    if (problems.fromAccountId) return;
    apply({ kind: 'transfer', input });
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
    const found = {
      ...(problems.amount && { amount: amountError(amountText, t('editor.amountRequired')) }),
      ...(problems.payee && { payee: t('editor.payeeRequired') }),
      ...(problems.date && { date: t('editor.dateInvalid') }),
      ...(problems.note && { note: t('editor.noteTooLong') }),
    };
    if (form.show(found, ['amount', 'payee', 'date', 'note'])) return;
    if (problems.accountId) return; // No account to pick: the select shows that already.
    apply({ kind: 'transaction', input });
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (transfer) submitTransfer();
    else submitTransaction();
  };

  const accountOptions = accounts.map((candidate) => (
    <NativeSelectOption key={candidate.id} value={candidate.id}>
      {candidate.name}
    </NativeSelectOption>
  ));

  const amountField = (
    <Field
      label={account ? `${t('editor.amount')} (${account.currency})` : t('editor.amount')}
      {...form.field('amount')}
    >
      {(control) => (
        <Input
          {...control}
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          className="tabular-nums"
          // A new transaction starts with the amount; an edit opens on what was saved.
          autoFocus={!original}
        />
      )}
    </Field>
  );

  const accountField = (
    <Field label={transfer ? t('editor.fromAccount') : t('editor.account')}>
      {(control) => (
        <NativeSelect
          {...control}
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
        >
          {accountOptions}
        </NativeSelect>
      )}
    </Field>
  );

  const deleteAll = () => {
    deleting.mutate(
      { remove: { transactions: existing.map((side) => side.id) } },
      {
        onSuccess: (undo) => {
          onDone();
          toast({
            message: isTransfer ? t('toast.deletedTransfer') : t('toast.deleted'),
            action: { label: t('toast.undo'), run: () => writer.write(undo) },
          });
        },
      },
    );
  };

  const footer =
    confirmingDelete && original ? (
      <div
        role="group"
        aria-labelledby={`${id}-delete-question`}
        className="flex flex-col gap-3 rounded-lg border border-destructive/40 p-4"
      >
        <p id={`${id}-delete-question`} className="text-body">
          {isTransfer ? t('editor.deleteTransferConfirm') : t('editor.deleteConfirm')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="destructive"
            disabled={deleting.isPending}
            onClick={deleteAll}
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
        <Button type="submit" form={formId} disabled={saving.isPending || deleting.isPending}>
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
    );

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      wide="drawer"
      title={original ? t('editor.editTitle') : t('editor.addTitle')}
      description={t('editor.description')}
      footer={footer}
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div>
          <RadioGroup
            aria-label={t('editor.direction')}
            aria-describedby={canTransfer ? undefined : `${id}-direction-hint`}
            value={direction}
            onValueChange={(value) => {
              const next = value === 'in' || value === 'transfer' ? value : 'out';
              const fields = { accountId, toAccountId, amount: amountText, received: receivedText };
              const moved = switchDirection(original, direction, next, fields, accounts);
              setAccountId(moved.accountId);
              setToAccountId(moved.toAccountId);
              setAmountText(moved.amount);
              setReceivedText(moved.received);
              setDirection(next);
            }}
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
            <Field label={t('editor.toAccount')} {...form.field('toAccount')}>
              {(control) => (
                <NativeSelect
                  {...control}
                  value={toAccountId}
                  onChange={(event) => setToAccountId(event.target.value)}
                >
                  {accountOptions}
                </NativeSelect>
              )}
            </Field>
            {amountField}
            {differentCurrencies && (
              <Field
                label={`${t('editor.received')} (${toAccount.currency})`}
                {...form.field('received')}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={receivedText}
                    onChange={(event) => setReceivedText(event.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    className="tabular-nums"
                  />
                )}
              </Field>
            )}
          </>
        ) : (
          <>
            {amountField}
            <Field label={t('editor.payee')} {...form.field('payee')}>
              {(control) => (
                <>
                  <Input
                    {...control}
                    value={payee}
                    onChange={(event) => setPayee(event.target.value)}
                    list={`${id}-payees`}
                    maxLength={maxPayeeLength}
                    autoComplete="off"
                  />
                  <datalist id={`${id}-payees`}>
                    {payees.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            <Field label={t('editor.category')}>
              {(control) => (
                <NativeSelect
                  {...control}
                  value={categoryId ?? ''}
                  onChange={(event) => setChosenCategory(event.target.value || null)}
                >
                  <CategoryOptions categories={choices} noneLabel={t('editor.uncategorized')} />
                </NativeSelect>
              )}
            </Field>
            {accountField}
          </>
        )}

        <Field label={t('editor.date')} {...form.field('date')}>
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

        <Field label={t('editor.note')} hint={t('editor.noteHint')} {...form.field('note')}>
          {(control) => (
            <Input
              {...control}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={maxNoteLength}
              autoComplete="off"
            />
          )}
        </Field>
      </form>
    </ResponsiveDialog>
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
