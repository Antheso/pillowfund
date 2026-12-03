import { groupings, isYearMonth, type GroupBy, type YearMonth } from '@pillowfund/core';
import { useSearchParams } from 'react-router';

type Param = 'month' | 'account' | 'category' | 'q' | 'group';

/**
 * The Transactions filters, kept in the URL (`/transactions?month=2026-11&account=…`): the
 * back button steps through them, a reload keeps them, and other screens can link to
 * "Transactions, filtered". Defaults stay out of the URL, so a plain `/transactions` is this
 * month, everything, grouped by day.
 */
export function useTransactionFilters(currentMonth: YearMonth) {
  const [params, setParams] = useSearchParams();

  const monthParam = params.get('month') ?? '';
  const month = isYearMonth(monthParam) ? monthParam : currentMonth;
  const group: GroupBy = groupings.find((value) => value === params.get('group')) ?? 'day';
  const accountId = params.get('account') || undefined;
  const categoryId = params.get('category') || undefined;
  const search = params.get('q') ?? '';

  /**
   * Changes some filters; `''` or a default removes the parameter. `replace` swaps the
   * history entry instead of adding one, for typing in search: one Back undoes the search,
   * not each letter.
   */
  const update = (changes: Partial<Record<Param, string>>, replace = false) => {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [name, value] of Object.entries(changes)) {
          const isDefault =
            value === '' ||
            (name === 'month' && value === currentMonth) ||
            (name === 'group' && value === 'day');
          if (isDefault) next.delete(name);
          else next.set(name, value);
        }
        return next;
      },
      { replace },
    );
  };

  const filtered = accountId !== undefined || categoryId !== undefined || search.trim() !== '';

  return {
    month,
    group,
    accountId,
    categoryId,
    search,
    filtered,
    setMonth: (value: YearMonth) => update({ month: value }),
    setGroup: (value: GroupBy) => update({ group: value }),
    setAccount: (value: string) => update({ account: value }),
    setCategory: (value: string) => update({ category: value }),
    // The first letter adds a history entry; the rest replace it.
    setSearch: (value: string) => update({ q: value }, params.has('q')),
    clear: () => update({ month: '', account: '', category: '', q: '' }),
  };
}
