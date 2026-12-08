import { groupsOf, maxFileBytes, type Account, type Currency } from '@pillowfund/core';
import { FileUp } from 'lucide-react';
import { useId, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatCurrencyName } from '@/app/format';
import { AccountDialog } from '@/components/accounts/AccountDialog';
import { Field } from '@/components/Field';
import { Button, buttonVariants } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useCollection } from '@/data/queries';
import { cn } from '@/lib/utils';
import { readImport } from './importClient';
import type { ReadFile } from './ImportWizard';
import {
  currencyProblem,
  guessMapping,
  rowsOf,
  type CurrencyProblem,
  type WizardState,
} from './wizardState';

const newAccountOption = 'new';

/** Step 1: which account, and the file. Recognized files go on to Review, others to Map. */
export function UploadStep(props: {
  formId: string;
  state: Extract<WizardState, { step: 'upload' }>;
  accounts: Account[];
  busy: boolean;
  onChange: (state: WizardState) => void;
  work: (task: () => Promise<void>) => Promise<void>;
  onReview: (next: ReadFile) => Promise<void>;
}) {
  const { t } = useTranslation();
  const currencyName = useFormatCurrencyName();
  const presets = useCollection('importPresets');
  const id = useId();
  const { state, onChange } = props;
  const [adding, setAdding] = useState<{ currency?: Currency } | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const account = props.accounts.find((candidate) => candidate.id === state.accountId);
  const groups = state.file && state.read ? groupsOf(state.read.rows) : [];
  const problem =
    state.file && state.read && account
      ? currencyProblem(rowsOf(state.read, state.group), account.currency)
      : null;

  const read = (file: File) => {
    const base = { step: 'upload', accountId: state.accountId } as const;
    // Checked before reading: dropped files skip the file type filter, and a huge one could
    // crash the tab while it's read into memory.
    if (file.size > maxFileBytes) {
      onChange({ ...base, file: null, problem: 'tooLarge' });
      return;
    }
    return props.work(async () => {
      setReading(file.name);
      try {
        const result = await readImport(new Uint8Array(await file.arrayBuffer()), presets);
        if (result.kind === 'problem') {
          onChange({ ...base, file: null, problem: result.problem });
          return;
        }
        const loaded = { name: file.name, header: result.header, cells: result.cells };
        if (result.kind === 'unrecognized') {
          onChange({ ...base, file: loaded, read: null, group: null, mapping: null });
          return;
        }
        const fileGroups = groupsOf(result.rows);
        onChange({
          ...base,
          file: loaded,
          read: result,
          group: fileGroups.length > 1 ? (fileGroups[0] ?? null) : null,
          mapping: null,
        });
      } finally {
        setReading(null);
      }
    });
  };

  const submit = () => {
    if (state.file === null || account === undefined) return;
    if (state.read === null) {
      onChange({
        step: 'map',
        accountId: state.accountId,
        file: state.file,
        mapping:
          state.mapping ?? guessMapping(state.file.header, state.file.cells, account.currency),
      });
      return;
    }
    const { file, read: fileRead, group, mapping } = state;
    void props.work(() =>
      props.onReview({ accountId: state.accountId, file, read: fileRead, group, mapping }),
    );
  };

  const drop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void read(file);
  };

  const problemText = (found: CurrencyProblem) =>
    found.kind === 'unsupported'
      ? t('import.problems.unsupported', { currency: currencyName(found.code, 'inSentence') })
      : t('import.problems.mismatch', {
          fileCurrency: currencyName(found.fileCurrency, 'inSentence'),
          account: account?.name ?? '',
          accountCurrency: account ? currencyName(account.currency, 'inSentence') : '',
        });

  return (
    <>
      <form
        id={props.formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="flex flex-col gap-5"
      >
        <Field label={t('import.into')}>
          {(control) => (
            <NativeSelect
              {...control}
              value={account ? state.accountId : ''}
              className="sm:max-w-xs"
              onChange={(event) => {
                if (event.target.value === newAccountOption) setAdding({});
                else onChange({ ...state, accountId: event.target.value });
              }}
            >
              {/* Without a chosen account, "New account…" would look selected and choosing it
                would fire no change. */}
              {account === undefined && (
                <NativeSelectOption value="" disabled>
                  {t('import.chooseAccount')}
                </NativeSelectOption>
              )}
              {props.accounts.map((option) => (
                <NativeSelectOption key={option.id} value={option.id}>
                  {option.name}
                </NativeSelectOption>
              ))}
              <NativeSelectOption value={newAccountOption}>
                {t('import.newAccount')}
              </NativeSelectOption>
            </NativeSelect>
          )}
        </Field>

        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
          className={cn(
            'flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-accent-border px-6 py-10 text-center has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring',
            dragging ? 'bg-secondary' : 'bg-muted',
          )}
        >
          <FileUp aria-hidden="true" className="size-12 text-link" strokeWidth={1.5} />
          {state.file ? (
            <p className="text-title font-bold break-all">
              {t('import.fileSummary', { name: state.file.name, count: state.file.cells.length })}
            </p>
          ) : (
            <>
              <p className="text-title font-bold">{t('import.drop')}</p>
              <p className="text-body text-muted-foreground">{t('import.or')}</p>
            </>
          )}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            aria-label={state.file ? t('import.chooseAnother') : t('import.choose')}
            aria-describedby={`${id}-recognized`}
            disabled={props.busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Cleared, so choosing the same file again (after fixing it) reads it again.
              event.target.value = '';
              if (file) void read(file);
            }}
          />
          <span aria-hidden="true" className={buttonVariants({ variant: 'outline' })}>
            {state.file ? t('import.chooseAnother') : t('import.choose')}
          </span>
          <p id={`${id}-recognized`} className="max-w-md text-small text-muted-foreground">
            {t('import.recognized')}
          </p>
        </label>

        <div role="status" className="empty:hidden">
          {reading && (
            <p className="text-body text-muted-foreground">
              {t('import.reading', { name: reading })}
            </p>
          )}
          {!reading && state.file === null && state.problem && (
            <Note>{t(`import.problems.${state.problem}`)}</Note>
          )}
          {!reading && problem && (
            <Note>
              {problemText(problem)}
              {problem.kind === 'mismatch' && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 flex"
                  onClick={() => setAdding({ currency: problem.fileCurrency })}
                >
                  {t('import.createAccount', {
                    currency: currencyName(problem.fileCurrency, 'inSentence'),
                  })}
                </Button>
              )}
            </Note>
          )}
          {!reading && state.file && state.read === null && (
            <p className="text-body text-muted-foreground">{t('import.needsMapping')}</p>
          )}
        </div>

        {groups.length > 1 && account && (
          <Field label={t('import.group', { account: account.name })}>
            {(control) => (
              <NativeSelect
                {...control}
                value={state.file === null ? '' : (state.group ?? '')}
                className="sm:max-w-xs"
                onChange={(event) => {
                  if (state.file !== null) onChange({ ...state, group: event.target.value });
                }}
              >
                {groups.map((group) => (
                  <NativeSelectOption key={group} value={group}>
                    {group}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
        )}

        <p className="text-small text-muted-foreground">{t('import.private')}</p>
      </form>

      {/* Outside the form: React events bubble through portals, so its submit would be ours. */}
      <AccountDialog
        open={adding !== null}
        currency={adding?.currency}
        onOpenChange={(open) => {
          if (!open) setAdding(null);
        }}
        onAdded={(added) => onChange({ ...state, accountId: added.id })}
      />
    </>
  );
}

/** A calm note for a file that can't go ahead as it is: soft amber, never red. */
function Note({ children }: { children: ReactNode }) {
  return <div className="rounded-md bg-over-soft px-4 py-3 text-body">{children}</div>;
}
