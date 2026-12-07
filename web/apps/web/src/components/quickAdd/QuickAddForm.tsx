import {
  newTransaction,
  parseQuickAdd,
  pickAccount,
  toIsoDate,
  type Category,
  type StorageChanges,
} from '@pillowfund/core';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFormatMoney } from '@/app/format';
import { quickAddAriaKeys, quickAddKeys } from '@/app/shortcuts';
import { CategoryOptions } from '@/components/CategoryOptions';
import { useField } from '@/components/useField';
import { useFormErrors } from '@/components/useFormErrors';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  useCategoryGuesser,
  useCollection,
  useRecordWriter,
  useSettings,
  useWrite,
} from '@/data/queries';
import { cn } from '@/lib/utils';
import { lastQuickAddAccount, rememberQuickAddAccount } from './lastAccount';

/** A category picked by hand, for the payee it was picked for. */
interface CategoryChoice {
  payee: string;
  categoryId: string | null;
}

/**
 * Quick add: one line like `12.50 coffee` becomes a transaction dated today. A preview under
 * the field shows what will be saved, with the guessed category and the account as selects
 * to change before pressing Enter. The field clears after adding, ready for the next one.
 *
 * `inline` is the Home version from the mockup (label, field, shortcut hint, Add button in one
 * row); `dialog` is the same inside the quick-add dialog, where the dialog title labels it.
 *
 * Props are destructured: once `props` holds a ref (`inputRef`), the React Compiler's lint
 * treats every `props.x` read as a ref read and flags it during render.
 */
export function QuickAddForm({
  variant,
  inputRef,
  autoFocus,
  onLeave,
}: {
  variant: 'inline' | 'dialog';
  inputRef?: (element: HTMLInputElement | null) => void;
  autoFocus?: boolean;
  /** Called when a link takes the user elsewhere, so a dialog can close. */
  onLeave?: () => void;
}) {
  const { t } = useTranslation();
  const formatMoney = useFormatMoney();
  const settings = useSettings();
  const accounts = useCollection('accounts')
    .filter((account) => !account.archived)
    .sort((a, b) => a.name.localeCompare(b.name));
  const categories = useCollection('categories');
  const transactions = useCollection('transactions');
  const guessCategory = useCategoryGuesser();
  const save = useWrite();
  const writer = useRecordWriter();
  const id = useId();
  const form = useFormErrors<'text'>();
  const input = useRef<HTMLInputElement | null>(null);

  const [text, setText] = useState('');
  const [accountId, setAccountId] = useState(lastQuickAddAccount);
  const [choice, setChoice] = useState<CategoryChoice | null>(null);
  /** The last one added, for the status line and Undo. */
  const [added, setAdded] = useState<{
    undo: StorageChanges;
    text: { amount: string; payee: string };
    undone: boolean;
  } | null>(null);

  const { amount, payee } = parseQuickAdd(text);
  const problem = amount === null ? 'needAmount' : payee === '' ? 'needPayee' : null;
  // While typing, the problem shows as a hint once there's something to read; pressing Add
  // turns it into an error, even for an empty field, so the button never seems to do nothing.
  const error = form.errors.text;
  const hint = problem !== null && text.trim() !== '' ? t(`quickAdd.${problem}`) : undefined;
  const field = useField({ hint, ...form.field('text') });

  const account = pickAccount({
    accounts,
    transactions,
    mainCurrency: settings.mainCurrency,
    preferredId: accountId,
  });
  if (!account) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-body text-muted-foreground">{t('quickAdd.noAccount')}</p>
        <Button asChild>
          <Link to="/accounts" onClick={onLeave}>
            {t('accounts.add')}
          </Link>
        </Button>
      </div>
    );
  }

  const kind: Category['kind'] = amount !== null && amount > 0 ? 'income' : 'expense';
  const choices = categories.filter((category) => !category.archived && category.kind === kind);
  // A hand-picked category holds while the payee stays the same and it still fits the kind
  // (adding a `+` turns spending into income, where a spending category can't go).
  const choiceHolds =
    choice !== null &&
    choice.payee === payee &&
    (choice.categoryId === null || choices.some((category) => category.id === choice.categoryId));
  const categoryId = choiceHolds ? choice.categoryId : guessCategory({ payee, kind });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (amount === null || problem !== null) {
      form.show({ text: t(`quickAdd.${problem ?? 'needAmount'}`) }, ['text']);
      return;
    }
    const transaction = newTransaction({
      accountId: account.id,
      date: toIsoDate(new Date()),
      amount,
      payee,
      categoryId,
    });
    save.mutate(
      { save: { transactions: [transaction] } },
      {
        onSuccess: (undo) => {
          rememberQuickAddAccount(account.id);
          setText('');
          setChoice(null);
          form.clear();
          setAdded({
            undo,
            text: { amount: formatMoney(amount, account.currency, { sign: 'always' }), payee },
            undone: false,
          });
        },
      },
    );
  };

  return (
    <form onSubmit={submit} noValidate>
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border border-border bg-card py-2 pr-2 pl-4',
          'has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring',
        )}
      >
        <Label
          {...field.label}
          className={cn(
            'text-label whitespace-nowrap text-muted-foreground',
            variant === 'dialog' && 'sr-only',
          )}
        >
          {t('quickAdd.label')}
        </Label>
        <input
          {...field.control}
          ref={(element: HTMLInputElement | null) => {
            input.current = element;
            field.control.ref?.(element);
            inputRef?.(element);
          }}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            form.clear();
            setAdded(null);
          }}
          // The dialog focuses its field on open, as a dialog should; Home never steals focus.
          autoFocus={autoFocus}
          placeholder={t('quickAdd.placeholder')}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-keyshortcuts={variant === 'inline' ? quickAddAriaKeys : undefined}
          className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-control outline-none placeholder:text-placeholder"
        />
        {variant === 'inline' && (
          <kbd className="hidden rounded-sm border border-border px-1.5 py-0.5 font-sans text-small text-muted-foreground md:inline">
            {quickAddKeys}
          </kbd>
        )}
        <Button type="submit" disabled={save.isPending}>
          {t('quickAdd.add')}
        </Button>
      </div>

      {(error ?? hint) && (
        <p
          id={error ? field.errorId : field.hintId}
          className={cn(
            'mt-2 px-1 text-small',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {error ?? hint}
        </p>
      )}

      {amount !== null && problem === null && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
          <p className="text-small">
            <span className="font-semibold tabular-nums">
              {formatMoney(amount, account.currency, { sign: 'always' })}
            </span>
            {` · ${payee} · ${t('dates.today')}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Label htmlFor={`${id}-category`} className="sr-only">
              {t('quickAdd.category')}
            </Label>
            <NativeSelect
              id={`${id}-category`}
              className="w-auto"
              value={categoryId ?? ''}
              onChange={(event) => setChoice({ payee, categoryId: event.target.value || null })}
            >
              <CategoryOptions categories={choices} noneLabel={t('quickAdd.uncategorized')} />
            </NativeSelect>

            {accounts.length > 1 && (
              <>
                <Label htmlFor={`${id}-account`} className="sr-only">
                  {t('quickAdd.account')}
                </Label>
                <NativeSelect
                  id={`${id}-account`}
                  className="w-auto"
                  value={account.id}
                  onChange={(event) => setAccountId(event.target.value)}
                >
                  {accounts.map((candidate) => (
                    <NativeSelectOption key={candidate.id} value={candidate.id}>
                      {candidate.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </>
            )}
          </div>
        </div>
      )}

      <div className={cn('flex items-baseline gap-2 px-1', added && 'mt-2')}>
        {/* Always present, so screen readers notice when the text appears. */}
        <p role="status" className="text-small text-muted-foreground">
          {added && t(added.undone ? 'quickAdd.removed' : 'quickAdd.added', added.text)}
        </p>
        {added && !added.undone && (
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-small text-link"
            onClick={() => {
              setAdded({ ...added, undone: true });
              input.current?.focus();
              void writer.write(added.undo);
            }}
          >
            {t('quickAdd.undo')}
          </Button>
        )}
      </div>
    </form>
  );
}
