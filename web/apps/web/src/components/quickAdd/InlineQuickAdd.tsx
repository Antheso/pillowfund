import { useEffect, useRef } from 'react';
import { useQuickAddControls } from './quickAddContext';
import { QuickAddForm } from './QuickAddForm';

/** Quick add as a field on the page (Home). While it's shown, ⌘K / Ctrl+K focuses it. */
export function InlineQuickAdd() {
  const { registerInline } = useQuickAddControls();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => registerInline(() => input.current?.focus()), [registerInline]);

  return (
    <QuickAddForm
      variant="inline"
      inputRef={(element) => {
        input.current = element;
      }}
    />
  );
}
