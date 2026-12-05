import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { WizardState } from './wizardState';

const steps = ['upload', 'map', 'review'] as const;

/** "1 · Upload, 2 · Map columns, 3 · Review", the current one marked for screen readers too. */
export function StepIndicator(props: { step: WizardState['step']; mapSkipped: boolean }) {
  const { t } = useTranslation();
  return (
    <ol aria-label={t('import.steps.label')} className="flex gap-2 text-small">
      {steps.map((step, index) => {
        const current = step === props.step;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'flex-1 rounded-md px-3 py-2',
              current ? 'bg-secondary font-bold text-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            {index + 1} · {t(`import.steps.${step}`)}
            {step === 'map' && props.mapSkipped && (
              <span className="block text-caption">{t('import.steps.skipped')}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
