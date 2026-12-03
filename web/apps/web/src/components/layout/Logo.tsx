import { useTranslation } from 'react-i18next';

/** The mascot (a pillow with a coin peeking out) and the name, as in the mockups. */
export function Logo() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" className="text-primary">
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
          className="fill-background"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
      <span className="text-lead font-bold">{t('app.name')}</span>
    </div>
  );
}
