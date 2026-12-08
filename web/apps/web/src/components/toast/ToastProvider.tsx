import { XIcon } from 'lucide-react';
import { Toast } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ToastContext, type ToastInput } from './toastContext';

/**
 * One toast at a time, at the bottom right on wide screens and above the bottom tabs on
 * phones. Radix announces it to screen readers and pauses its timer while the pointer or
 * focus is on it, so Undo doesn't vanish while someone reaches for it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<{ id: number; input: ToastInput } | null>(null);

  const show = (input: ToastInput) =>
    setCurrent((previous) => ({ id: (previous?.id ?? 0) + 1, input }));
  const { action } = current?.input ?? {};

  return (
    <Toast.Provider duration={6000} label={t('toast.announcement')}>
      <ToastContext value={show}>{children}</ToastContext>
      {current && (
        <Toast.Root
          key={current.id}
          type={action ? 'foreground' : 'background'}
          onOpenChange={(open) => {
            if (!open) setCurrent(null);
          }}
          className="flex items-center gap-3 rounded-lg border border-border bg-popover py-3 pr-2 pl-4 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4"
        >
          <Toast.Description className="flex-1 text-body">
            {current.input.message}
          </Toast.Description>
          {action && (
            <Toast.Action altText={action.label} asChild>
              <Button variant="outline" onClick={() => void action.run()}>
                {action.label}
              </Button>
            </Toast.Action>
          )}
          <Toast.Close asChild>
            <Button variant="ghost" size="icon-sm" aria-label={t('toast.dismiss')}>
              <XIcon aria-hidden="true" />
            </Button>
          </Toast.Close>
        </Toast.Root>
      )}
      <Toast.Viewport
        label={t('toast.region')}
        className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col outline-none md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
      />
    </Toast.Provider>
  );
}
