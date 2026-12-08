import {
  accountsByName,
  groupings,
  uncategorized,
  type Account,
  type Category,
  type GroupBy,
} from '@pillowfund/core';
import { SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMediaQuery, wideScreen } from '@/app/media';
import { CategoryOptions } from '@/components/CategoryOptions';
import { Field } from '@/components/Field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { useTransactionFilters } from './useTransactionFilters';

type Filters = ReturnType<typeof useTransactionFilters>;

interface Props {
  filters: Filters;
  accounts: readonly Account[];
  categories: readonly Category[];
}

const activeFilter =
  'border-primary bg-secondary font-semibold text-secondary-foreground hover:bg-secondary';

/**
 * Search, account and category filters, and group by. On phones only search stays on screen;
 * the rest is in a sheet behind a "Filters" button.
 */
export function TransactionFilters(props: Props) {
  const { t } = useTranslation();
  const wide = useMediaQuery(wideScreen);
  const id = useId();
  const { filters } = props;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        <Label htmlFor={`${id}-search`} className="sr-only">
          {t('transactions.search')}
        </Label>
        <Input
          id={`${id}-search`}
          type="search"
          value={filters.search}
          onChange={(event) => filters.setSearch(event.target.value)}
          placeholder={t('transactions.searchPlaceholder')}
          className="bg-card"
        />
        {!wide && <FiltersSheet {...props} />}
      </div>
      {wide && (
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor={`${id}-account`} className="sr-only">
            {t('transactions.account')}
          </Label>
          <AccountSelect id={`${id}-account`} {...props} />
          <Label htmlFor={`${id}-category`} className="sr-only">
            {t('transactions.category')}
          </Label>
          <CategorySelect id={`${id}-category`} {...props} />
          <GroupBySwitch value={filters.group} onChange={filters.setGroup} className="ml-auto" />
        </div>
      )}
    </div>
  );
}

function FiltersSheet(props: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { filters } = props;
  const count = Number(filters.accountId !== undefined) + Number(filters.categoryId !== undefined);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/* A Radix trigger, so focus comes back to it when the sheet closes. */}
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className={cn('shrink-0', count > 0 && activeFilter)}
          aria-label={count > 0 ? t('transactions.filtersOn', { count }) : undefined}
        >
          <SlidersHorizontal aria-hidden="true" />
          {t('transactions.filters')}
          {count > 0 && <span aria-hidden="true">· {count}</span>}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="bottom"
        closeLabel={t('nav.close')}
        aria-describedby={undefined}
        className="max-h-dvh gap-5 overflow-y-auto p-6"
      >
        <SheetHeader className="p-0">
          <SheetTitle className="text-heading font-bold">{t('transactions.filters')}</SheetTitle>
        </SheetHeader>
        <Field label={t('transactions.account')}>
          {({ id }) => <AccountSelect id={id} {...props} />}
        </Field>
        <Field label={t('transactions.category')}>
          {({ id }) => <CategorySelect id={id} {...props} />}
        </Field>
        <GroupBySwitch value={filters.group} onChange={filters.setGroup} className="w-full" />
        <Button onClick={() => setOpen(false)}>{t('transactions.done')}</Button>
      </SheetContent>
    </Sheet>
  );
}

function AccountSelect({ id, filters, accounts }: Props & { id: string }) {
  const { t } = useTranslation();
  return (
    <NativeSelect
      id={id}
      className={cn('sm:w-auto', filters.accountId !== undefined && selectActive)}
      value={filters.accountId ?? ''}
      onChange={(event) => filters.setAccount(event.target.value)}
    >
      <NativeSelectOption value="">{t('transactions.allAccounts')}</NativeSelectOption>
      {/* Archived accounts too: their transactions still show. */}
      {accountsByName(accounts).map((account) => (
        <NativeSelectOption key={account.id} value={account.id}>
          {account.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function CategorySelect({ id, filters, categories }: Props & { id: string }) {
  const { t } = useTranslation();
  return (
    <NativeSelect
      id={id}
      className={cn('sm:w-auto', filters.categoryId !== undefined && selectActive)}
      value={filters.categoryId ?? ''}
      onChange={(event) => filters.setCategory(event.target.value)}
    >
      <NativeSelectOption value="">{t('transactions.allCategories')}</NativeSelectOption>
      <NativeSelectOption value={uncategorized}>
        {t('transactions.uncategorized')}
      </NativeSelectOption>
      <CategoryOptions categories={categories} />
    </NativeSelect>
  );
}

const selectActive =
  '[&_select]:border-primary [&_select]:bg-secondary [&_select]:font-semibold [&_select]:text-secondary-foreground';

/** Day, account or category, as pressed buttons in a group (the mockup's segmented control). */
function GroupBySwitch(props: {
  value: GroupBy;
  onChange: (value: GroupBy) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className={cn('flex items-center gap-0.5 rounded-lg bg-track p-1', props.className)}
    >
      <span id={labelId} className="px-2 text-small text-muted-foreground">
        {t('transactions.groupBy')}
      </span>
      {groupings.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={props.value === value}
          onClick={() => props.onChange(value)}
          className={cn(
            'flex-1 rounded-md px-3.5 py-2 text-label outline-none focus-visible:ring-3 focus-visible:ring-ring',
            props.value === value && 'bg-card font-semibold',
          )}
        >
          {t(`transactions.groupings.${value}`)}
        </button>
      ))}
    </div>
  );
}
