import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/**
 * The mascot (a pillow with a coin peeking out), drawn in the accent color. Decorative. The
 * coin is filled with the surface behind it (`on`), so it covers the pillow's outline.
 */
export function Mascot({
  className,
  on = 'background',
}: {
  className?: string;
  on?: 'background' | 'card';
}) {
  return (
    <svg
      viewBox="0 0 30 30"
      aria-hidden="true"
      className={cn('size-[30px] text-primary', className)}
    >
      <rect
        x="2"
        y="8"
        width="26"
        height="16"
        rx="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle
        cx="22"
        cy="8"
        r="5"
        className={on === 'card' ? 'fill-card' : 'fill-background'}
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The mascot and the name, as in the mockups. */
export function Logo() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2.5">
      <Mascot />
      <span className="text-lead font-bold">{t('app.name')}</span>
    </div>
  );
}
