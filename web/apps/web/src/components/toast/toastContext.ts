import { createContext, use } from 'react';

export interface ToastInput {
  message: string;
  /** Undo, usually. Runs once; the toast closes. */
  action?: { label: string; run: () => void | Promise<void> };
}

export const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/** Shows a short message at the bottom of the screen, replacing any toast already there. */
export function useToast(): (toast: ToastInput) => void {
  const toast = use(ToastContext);
  if (!toast) throw new Error('useToast needs a <ToastProvider> above it');
  return toast;
}
