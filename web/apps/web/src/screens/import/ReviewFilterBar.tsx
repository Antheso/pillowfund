import type { Category } from '@pillowfund/core';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@/components/ui/native-select';
import type { ReviewFilter } from './reviewFilter';

/**
 * The "Show" menu over the Review rows, with live counts. Choices with no rows are left out,
 * except the one picked. "Refresh list" appears once the rows shown no longer match it.
 */
export function ReviewFilterBar(props: {
  filter: ReviewFilter;
  counts: Map<ReviewFilter, number>;
  categories: readonly Category[];
  stale: boolean;
  onPick: (filter: ReviewFilter) => void;
}) {
  const { t } = useTranslation();
  const selectId = useId();
  const shows = (filter: ReviewFilter) =>
    filter === props.filter || (props.counts.get(filter) ?? 0) > 0;
  const count = (filter: ReviewFilter) => ({ count: props.counts.get(filter) ?? 0 });
  const categories = props.categories.filter((category) => shows(`category:${category.id}`));

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor={selectId} className="text-body font-semibold">
        {t('import.review.filter.label')}
      </label>
      <NativeSelect
        id={selectId}
        value={props.filter}
        className="w-auto min-w-52"
        onChange={(event) => props.onPick(event.target.value as ReviewFilter)}
      >
        {(['all', 'needCategory', 'transfers', 'skipped'] as const).filter(shows).map((filter) => (
          <NativeSelectOption key={filter} value={filter}>
            {t(`import.review.filter.${filter}`, count(filter))}
          </NativeSelectOption>
        ))}
        {categories.length > 0 && (
          <NativeSelectOptGroup label={t('import.review.filter.categories')}>
            {categories.map((category) => (
              <NativeSelectOption key={category.id} value={`category:${category.id}`}>
                {t('import.review.filter.category', {
                  name: category.name,
                  ...count(`category:${category.id}`),
                })}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
        )}
      </NativeSelect>
      {props.stale && (
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 text-small text-link"
          onClick={() => props.onPick(props.filter)}
        >
          {t('import.review.filter.refresh')}
        </Button>
      )}
    </div>
  );
}
