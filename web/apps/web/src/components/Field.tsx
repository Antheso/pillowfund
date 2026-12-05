import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';

/** A label, the control, and a hint or an error below it (linked by `aria-describedby`). */
export function Field(props: {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.children}
      {props.error ? (
        <p id={`${props.id}-error`} className="text-small text-destructive">
          {props.error}
        </p>
      ) : (
        props.hint && (
          <p id={`${props.id}-hint`} className="text-small text-muted-foreground">
            {props.hint}
          </p>
        )
      )}
    </div>
  );
}
