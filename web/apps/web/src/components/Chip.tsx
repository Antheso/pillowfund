import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** A small rounded label, such as a category or a currency. */
export function Chip({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground',
        className,
      )}
      {...props}
    />
  );
}
