import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMediaQuery, wideScreen } from '@/app/media';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { DiscardContext, type DiscardGuard } from './discardQuestion';
import { useReturnFocus, type FocusFallback } from './useReturnFocus';

/**
 * A dialog with a title, a body that scrolls and a footer that stays put. On wide screens a
 * centered dialog or a drawer from the right; on phones a sheet that fills the screen, so the
 * keyboard has room. With a `guard`, closing (×, Esc) asks first and clicking outside does
 * nothing: the easiest accidental close, especially on a trackpad.
 */
export function ResponsiveDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wide: 'dialog' | 'drawer';
  title: string;
  description?: string;
  /** Buttons outside the body's `<form>` submit it with `form={id}`. */
  footer?: ReactNode;
  guard?: DiscardGuard | undefined;
  /** Width of the centered dialog, e.g. `sm:max-w-3xl`. */
  className?: string;
  /** Where focus goes on close if the element that opened the dialog is gone. */
  focusFallback?: FocusFallback | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const wide = useMediaQuery(wideScreen);
  const id = useId();
  const [pending, setPending] = useState<((discard: boolean) => void) | null>(null);
  const { guard } = props;
  const returnFocus = useReturnFocus(props.focusFallback);

  const ask = () =>
    guard ? new Promise<boolean>((resolve) => setPending(() => resolve)) : Promise.resolve(true);
  const answer = (discard: boolean) => {
    pending?.(discard);
    setPending(null);
  };
  const requestOpenChange = (open: boolean) => {
    if (open || !guard) return props.onOpenChange(open);
    // Esc while the question is up means "keep".
    if (pending) return answer(false);
    void ask().then((discard) => {
      if (discard) props.onOpenChange(false);
    });
  };
  const preventOutsideClose = (event: Event) => {
    if (guard) event.preventDefault();
  };

  const footer =
    pending && guard ? (
      <div role="group" aria-labelledby={`${id}-question`} className="flex flex-col gap-3">
        <div>
          <p id={`${id}-question`} className="text-body font-semibold">
            {guard.question}
          </p>
          <p className="mt-1 text-body text-muted-foreground">{guard.detail}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button autoFocus onClick={() => answer(false)}>
            {guard.keep}
          </Button>
          <Button variant="outline" onClick={() => answer(true)}>
            {guard.discard}
          </Button>
        </div>
      </div>
    ) : (
      props.footer
    );

  const content = (
    <DiscardContext value={{ asking: pending !== null, ask }}>
      <div className="flex flex-col gap-2 px-6 pt-6 pr-14 pb-2">
        <DialogTitle className="text-heading font-bold">{props.title}</DialogTitle>
        {props.description && (
          <DialogDescription className="text-body">{props.description}</DialogDescription>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{props.children}</div>
      {footer !== undefined && (
        <div className="border-t border-border px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {footer}
        </div>
      )}
    </DiscardContext>
  );
  const describedBy = props.description ? {} : { 'aria-describedby': undefined };

  if (wide && props.wide === 'dialog') {
    return (
      <Dialog open={props.open} onOpenChange={requestOpenChange}>
        <DialogContent
          closeLabel={t('nav.close')}
          onInteractOutside={preventOutsideClose}
          {...returnFocus}
          className={cn('flex max-h-[85dvh] flex-col gap-0 p-0', props.className)}
          {...describedBy}
        >
          {content}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={props.open} onOpenChange={requestOpenChange}>
      <SheetContent
        side={wide ? 'right' : 'bottom'}
        closeLabel={t('nav.close')}
        onInteractOutside={preventOutsideClose}
        {...returnFocus}
        className={cn('gap-0 p-0', wide ? 'w-full sm:max-w-md' : 'data-[side=bottom]:h-dvh')}
        {...describedBy}
      >
        {content}
      </SheetContent>
    </Sheet>
  );
}
