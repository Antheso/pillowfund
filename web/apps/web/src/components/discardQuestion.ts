import { createContext, use } from 'react';

/** The question asked before closing loses work, in the caller's words. */
export interface DiscardGuard {
  question: string;
  detail: string;
  keep: string;
  discard: string;
}

export interface DiscardQuestion {
  asking: boolean;
  /** Asks the guard's question; `true` means discard. Without a guard, nothing is lost. */
  ask: () => Promise<boolean>;
}

export const DiscardContext = createContext<DiscardQuestion | null>(null);

/** For content that needs the dialog's question itself, such as before leaving the page. */
export function useDiscardQuestion(): DiscardQuestion {
  const question = use(DiscardContext);
  if (!question) throw new Error('useDiscardQuestion needs a <ResponsiveDialog> above it');
  return question;
}
