import { useEffect, useRef, useState } from 'react';

/** Error text by field; a field without one has none. */
export type FieldErrors<Name extends string> = { [N in Name]?: string | undefined };

/**
 * A form's errors, one per field. `show` puts them under their fields and focuses the first
 * in the given order, so keyboard and screen reader users land on what to fix. Spread
 * `field(name)` on each `Field` (or pass it to `useField`).
 */
export function useFormErrors<Name extends string>() {
  const [errors, setErrors] = useState<FieldErrors<Name>>({});
  const controls = useRef(new Map<Name, HTMLElement>());
  // A new object each time, so submitting twice focuses twice.
  const [focusing, setFocusing] = useState<{ name: Name } | null>(null);

  // After rendering, so the control is announced with its error, not the hint it had before.
  useEffect(() => {
    if (focusing) controls.current.get(focusing.name)?.focus();
  }, [focusing]);

  return {
    errors,
    /**
     * Shows `found` and focuses its first error in `order`; with an empty order, focus stays
     * where it is. Returns whether there was anything to fix.
     */
    show(found: FieldErrors<Name>, order: readonly Name[]) {
      setErrors(found);
      const first = order.find((name) => found[name]);
      if (first !== undefined) setFocusing({ name: first });
      return first !== undefined;
    },
    clear() {
      setErrors({});
    },
    field(name: Name) {
      return {
        error: errors[name],
        controlRef: (element: HTMLElement | null) => {
          if (element) controls.current.set(name, element);
          else controls.current.delete(name);
        },
      };
    },
  };
}
