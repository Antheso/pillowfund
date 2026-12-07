import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { useField, type ControlProps, type FieldOptions } from './useField';

/** A label, the control, and its error or else its hint below it. */
export function Field(
  props: FieldOptions & {
    label: string;
    children: (control: ControlProps) => ReactNode;
  },
) {
  const { control, label, hintId, errorId } = useField(props);
  return (
    <div className="flex flex-col gap-2">
      <Label {...label}>{props.label}</Label>
      {props.children(control)}
      {props.error ? (
        <p id={errorId} className="text-small text-destructive">
          {props.error}
        </p>
      ) : (
        props.hint && (
          <p id={hintId} className="text-small text-muted-foreground">
            {props.hint}
          </p>
        )
      )}
    </div>
  );
}
