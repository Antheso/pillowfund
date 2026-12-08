import { useId } from 'react';

/** What a field's control is given: spread it on the input or select. */
export interface ControlProps {
  id: string;
  ref: ((element: HTMLElement | null) => void) | undefined;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
}

export interface FieldOptions {
  hint?: string | undefined;
  error?: string | undefined;
  /** Where the control goes when its error is focused; `useFormErrors().field` gives it. */
  controlRef?: ((element: HTMLElement | null) => void) | undefined;
}

/**
 * Ids and aria attributes linking a control to its label, and to its error or else its hint.
 * For a field laid out its own way; `Field` is the usual layout.
 */
export function useField({ hint, error, controlRef }: FieldOptions) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const control: ControlProps = {
    id,
    ref: controlRef,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? errorId : hint ? hintId : undefined,
  };
  return { control, label: { htmlFor: id }, hintId, errorId };
}
