import { cn } from '@/lib/utils';

/**
 * A spent-vs-limit bar, lavender until the limit and soft amber past it. Decorative: the
 * text next to it says the same in words, so screen readers skip the bar.
 */
export function ProgressBar(props: { spent: number; limit: number; className?: string }) {
  const { spent, limit } = props;
  const over = spent > limit;
  const percent = limit > 0 ? Math.min(100, Math.max(0, Math.round((spent * 100) / limit))) : 0;
  return (
    <div
      aria-hidden="true"
      className={cn('h-2 overflow-hidden rounded-full bg-track', props.className)}
    >
      <div
        className={cn('h-full rounded-full', over ? 'bg-over' : 'bg-primary')}
        style={{ width: `${over ? 100 : percent}%` }}
      />
    </div>
  );
}
