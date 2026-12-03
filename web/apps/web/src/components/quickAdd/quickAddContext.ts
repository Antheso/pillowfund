import { createContext, useContext } from 'react';

/**
 * How the layout and a screen share quick add. The layout listens for ⌘K / Ctrl+K; when the
 * current screen shows quick add inline (Home), it registers a way to focus that field, and
 * the shortcut focuses it. On any other screen the shortcut opens the quick-add dialog.
 */
export interface QuickAddControls {
  /** Call with a function that focuses the inline field; returns the function to unregister. */
  registerInline: (focus: () => void) => () => void;
}

export const QuickAddContext = createContext<QuickAddControls | null>(null);

export function useQuickAddControls(): QuickAddControls {
  const controls = useContext(QuickAddContext);
  if (!controls) throw new Error('useQuickAddControls needs the AppLayout around it');
  return controls;
}
