import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** A surface from the mockups: 12px corners, a soft border, no shadow. */
export function Card({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <section className={cn('rounded-lg border border-border bg-card p-6', className)}>
      {children}
    </section>
  );
}
