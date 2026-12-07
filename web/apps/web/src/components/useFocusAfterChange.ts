import { useEffect, useRef, useState } from 'react';
import type { FocusFallback } from './useReturnFocus';

const rowAttribute = 'data-focus-row';
const controls =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Marks a list row by its record's ID, so `useFocusAfterChange` can find it after a change. */
export function focusRow(id: string) {
  return { [rowAttribute]: id };
}

/**
 * Keeps keyboard users' place when an action moves or removes a list row. Wrap the change:
 * once the list has re-rendered, focus goes to the row's first control wherever it is now (it
 * may have moved to another list), else to the row that followed it, else the one before, else
 * `fallback`, such as the section heading.
 */
export function useFocusAfterChange() {
  const pending = useRef<{ ids: string[]; fallback: FocusFallback | undefined } | null>(null);
  const [, rerender] = useState(0);

  useEffect(() => {
    const request = pending.current;
    if (!request) return;
    pending.current = null;
    for (const id of request.ids) {
      const control = findRow(id)?.querySelector<HTMLElement>(controls);
      if (control) return control.focus();
    }
    request.fallback?.()?.focus();
  });

  return async <T>(id: string, fallback: FocusFallback | undefined, change: () => Promise<T>) => {
    const ids = [id, ...neighbours(id)];
    const result = await change();
    pending.current = { ids, fallback };
    rerender((count) => count + 1);
    return result;
  };
}

function findRow(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${rowAttribute}="${CSS.escape(id)}"]`);
}

/** The rows after `id` in its list, then the ones before it, nearest first. */
function neighbours(id: string): string[] {
  const rows = [...(findRow(id)?.parentElement?.children ?? [])]
    .map((row) => row.getAttribute(rowAttribute))
    .filter((rowId) => rowId !== null);
  const at = rows.indexOf(id);
  return at === -1 ? [] : [...rows.slice(at + 1), ...rows.slice(0, at).reverse()];
}
