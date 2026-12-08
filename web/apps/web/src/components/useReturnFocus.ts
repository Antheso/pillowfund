import { useRef, type FocusEvent } from 'react';

/** Where focus goes when a dialog's opener is gone, such as a list's heading. */
export type FocusFallback = () => HTMLElement | null | undefined;

/**
 * Sends focus back to whatever had it when a dialog opened: a plain button, a list row, or the
 * field ⌘K / Ctrl+K was pressed in. Radix only returns focus to its own trigger, and dialogs
 * here open from plain buttons, so without this focus lands on the page body. If the opener
 * is gone, focus goes to `fallback`; if something outside already took focus (a list placing
 * it after a change), it stays there. Spread the result onto the Radix content.
 */
export function useReturnFocus(fallback?: FocusFallback) {
  // `undefined` until focus first enters the dialog; `null` when it came from nowhere.
  const opener = useRef<HTMLElement | null | undefined>(undefined);
  const remember = (element: EventTarget | null) => {
    if (opener.current === undefined) {
      // Safari doesn't focus a clicked button, so the body may be all there is: no opener.
      opener.current = element instanceof HTMLElement && element !== document.body ? element : null;
    }
  };
  return {
    // A field with `autoFocus` takes focus as it mounts, before Radix moves focus in; the
    // focus event still says where it came from.
    onFocusCapture: (event: FocusEvent) => remember(event.relatedTarget),
    onOpenAutoFocus: () => remember(document.activeElement),
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const element = opener.current;
      opener.current = undefined;
      const current = document.activeElement;
      if (current && current !== document.body) return;
      (element?.isConnected ? element : fallback?.())?.focus();
    },
  };
}
