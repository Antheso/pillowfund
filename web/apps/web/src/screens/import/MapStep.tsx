import {
  cellValue,
  currencies,
  parseBankAmount,
  parseBankDate,
  presetId,
  type Account,
  type BankDateFormat,
} from '@pillowfund/core';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatCurrencyName, useFormatMoney, useFormatShortDate } from '@/app/format';
import { Field } from '@/components/Field';
import { useFormErrors, type FieldErrors } from '@/components/useFormErrors';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useRecordWriter } from '@/data/queries';
import { rereadImport } from './importClient';
import type { ReadFile } from './ImportWizard';
import {
  mappingPreset,
  mappingProblems,
  type Mapping,
  type MappingProblems,
  type WizardState,
} from './wizardState';

type Column = 'date' | 'amount' | 'payee' | 'note';
const columns: Column[] = ['date', 'amount', 'payee', 'note'];
const dateFormats: BankDateFormat[] = ['YYYY-MM-DD', 'DD.MM.YYYY'];
const previewRows = 5;
const maxExample = 30;

/**
 * Step 2, for a format Pillowfund doesn't know yet: which column is which. Continuing saves
 * the mapping as a preset, so the same bank's next file goes straight to Review.
 */
export function MapStep(props: {
  formId: string;
  state: Extract<WizardState, { step: 'map' }>;
  account: Account;
  onChange: (state: WizardState) => void;
  work: (task: () => Promise<void>) => Promise<void>;
  onReview: (next: ReadFile) => Promise<void>;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const shortDate = useFormatShortDate();
  const currencyName = useFormatCurrencyName();
  const writer = useRecordWriter();
  const id = useId();
  const form = useFormErrors<Column | 'currency'>();
  const { state, account } = props;
  const { file, mapping } = state;
  const [submitted, setSubmitted] = useState(false);
  const [noneRead, setNoneRead] = useState(false);

  const update = (changes: Partial<Mapping>) => {
    setNoneRead(false);
    props.onChange({ ...state, mapping: { ...mapping, ...changes } });
  };

  const columnName = (index: number) =>
    file.header[index]?.trim() || t('import.map.column', { number: index + 1 });
  const example = (index: number) =>
    file.cells
      .map((row) => cellValue(row[index] ?? ''))
      .find((value) => value !== '')
      ?.slice(0, maxExample);
  const roleLabels: Record<Column, string> = {
    date: t('import.map.date'),
    amount: t('import.map.amount'),
    payee: t('import.map.payee'),
    note: t('import.map.noteColumn'),
  };
  const fieldLabels: Record<Column, string> = { ...roleLabels, note: t('import.map.note') };
  const roleOf = (index: number) => columns.find((column) => mapping[column] === index);

  const errorText = (problem: 'required' | 'same' | undefined, required: string) =>
    problem === 'same' ? t('import.map.same') : problem === 'required' ? required : undefined;
  const errorTexts = (found: MappingProblems) => ({
    date: errorText(found.date, t('import.map.required')),
    amount: errorText(found.amount, t('import.map.required')),
    payee: errorText(found.payee, t('import.map.required')),
    currency: errorText(found.currency, t('import.map.currencyRequired')),
  });
  // Once submitted, errors follow the mapping as it changes, so they're worked out on every
  // render rather than kept from the submit.
  const errors: FieldErrors<Column | 'currency'> = submitted
    ? errorTexts(mappingProblems(mapping))
    : {};
  const field = (name: Column | 'currency') => ({ ...form.field(name), error: errors[name] });

  const submit = () => {
    setSubmitted(true);
    const found = errorTexts(mappingProblems(mapping));
    if (form.show(found, ['date', 'amount', 'payee', 'currency'])) return;
    void props.work(async () => {
      const preset = mappingPreset(await presetId(file.header), file.name, file.header, mapping);
      const read = await rereadImport(file.header, file.cells, preset);
      if (read.rows.length === 0) {
        setNoneRead(true);
        return;
      }
      if (mapping.remember) await writer.write({ save: { importPresets: [preset] } });
      await props.onReview({
        accountId: state.accountId,
        file,
        read: { kind: 'read', header: file.header, cells: file.cells, ...read },
        group: null,
        mapping,
      });
    });
  };

  const previewCell = (text: string, column: Column | undefined) => {
    const value = cellValue(text);
    let shown: string | null = value;
    if (column === 'date') {
      const date = parseBankDate(value, mapping.dateFormat);
      shown = date && shortDate(date);
    } else if (column === 'amount') {
      const amount = parseBankAmount(value, mapping.decimalSeparator);
      shown = amount === null ? null : money(amount, mapping.currency ?? account.currency);
    }
    return (
      shown ?? <span className="text-muted-foreground italic">{t('import.map.unreadable')}</span>
    );
  };

  return (
    <form
      id={props.formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-6"
    >
      <div>
        <p className="text-body font-semibold break-all">
          {t('import.fileSummary', { name: file.name, count: file.cells.length })}
        </p>
        <p className="mt-1 text-small text-muted-foreground">
          {t('import.map.into', { account: account.name })}
        </p>
      </div>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-4 text-title font-bold">{t('import.map.question')}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {columns.map((column) => (
            <Field key={column} label={fieldLabels[column]} {...field(column)}>
              {(control) => (
                <NativeSelect
                  {...control}
                  value={mapping[column] ?? ''}
                  onChange={(event) =>
                    update({
                      [column]: event.target.value === '' ? null : Number(event.target.value),
                    })
                  }
                >
                  <NativeSelectOption value="">
                    {column === 'note' ? t('import.map.skip') : t('import.map.pick')}
                  </NativeSelectOption>
                  {file.header.map((_, index) => (
                    <NativeSelectOption key={index} value={index}>
                      {[columnName(index), example(index)].filter(Boolean).join(' · ')}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
            </Field>
          ))}

          <Field label={t('import.map.dateFormat')}>
            {(control) => (
              <NativeSelect
                {...control}
                value={mapping.dateFormat}
                onChange={(event) => {
                  const chosen = dateFormats.find((format) => format === event.target.value);
                  if (chosen) update({ dateFormat: chosen });
                }}
              >
                {dateFormats.map((format) => (
                  <NativeSelectOption key={format} value={format}>
                    {format}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>

          <Field label={t('import.map.decimal')}>
            {(control) => (
              <NativeSelect
                {...control}
                value={mapping.decimalSeparator}
                onChange={(event) =>
                  update({ decimalSeparator: event.target.value === ',' ? ',' : '.' })
                }
              >
                <NativeSelectOption value=",">{t('import.map.comma')}</NativeSelectOption>
                <NativeSelectOption value=".">{t('import.map.dot')}</NativeSelectOption>
              </NativeSelect>
            )}
          </Field>

          <Field label={t('import.map.currency')} {...field('currency')}>
            {(control) => (
              <NativeSelect
                {...control}
                value={mapping.currency ?? ''}
                onChange={(event) =>
                  update({
                    currency:
                      currencies.find((currency) => currency === event.target.value) ?? null,
                  })
                }
              >
                {currencies.map((currency) => (
                  <NativeSelectOption key={currency} value={currency}>
                    {`${currencyName(currency)} (${currency})`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
        </div>
      </fieldset>

      <section aria-labelledby={`${id}-preview`} className="flex flex-col gap-3">
        <h3 id={`${id}-preview`} className="text-title font-bold">
          {t('import.map.preview')}
        </h3>
        {noneRead && (
          <p role="alert" className="text-small text-destructive">
            {t('import.map.noneRead')}
          </p>
        )}
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-small tabular-nums">
            <thead className="bg-muted">
              <tr>
                {file.header.map((_, index) => {
                  const role = roleOf(index);
                  return (
                    <th
                      key={index}
                      scope="col"
                      className="px-3 py-2 text-left font-semibold whitespace-nowrap"
                    >
                      {columnName(index)}
                      {role && <span className="font-normal text-link"> → {roleLabels[role]}</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {file.cells.slice(0, previewRows).map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-border">
                  {file.header.map((_, index) => (
                    <td key={index} className="px-3 py-2 whitespace-nowrap">
                      {previewCell(row[index] ?? '', roleOf(index))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-small text-muted-foreground">{t('import.map.ignored')}</p>
      </section>

      <label className="flex items-center gap-3 text-body">
        <input
          type="checkbox"
          className="size-5 accent-primary"
          checked={mapping.remember}
          onChange={(event) => update({ remember: event.target.checked })}
        />
        {t('import.map.remember')}
      </label>
    </form>
  );
}
