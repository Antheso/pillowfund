import type { NamedDraft } from '@pillowfund/core';

/** What the Review step's "Show" menu narrows the rows to. */
export type ReviewFilter = 'all' | 'needCategory' | 'transfers' | 'skipped' | `category:${string}`;

/** The same test as the summary's "needs a category" count. */
export function needsCategory(draft: NamedDraft): boolean {
  return draft.include && draft.transfer?.link !== true && draft.categoryId === null;
}

function filtersOf(draft: NamedDraft): ReviewFilter[] {
  const filters: ReviewFilter[] = ['all'];
  if (!draft.include) filters.push('skipped');
  if (draft.transfer?.link === true) filters.push('transfers');
  else if (draft.categoryId !== null) filters.push(`category:${draft.categoryId}`);
  if (needsCategory(draft)) filters.push('needCategory');
  return filters;
}

/** Indexes of the drafts a filter shows, in file order. */
export function filterRows(drafts: readonly NamedDraft[], filter: ReviewFilter): number[] {
  const rows: number[] = [];
  drafts.forEach((draft, index) => {
    if (filtersOf(draft).includes(filter)) rows.push(index);
  });
  return rows;
}

/** How many drafts each filter shows, in one pass; filters with none are left out. */
export function filterCounts(drafts: readonly NamedDraft[]): Map<ReviewFilter, number> {
  const counts = new Map<ReviewFilter, number>();
  for (const draft of drafts) {
    for (const filter of filtersOf(draft)) counts.set(filter, (counts.get(filter) ?? 0) + 1);
  }
  return counts;
}
