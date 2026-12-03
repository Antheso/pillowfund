import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { QuickAddForm } from './QuickAddForm';

/**
 * Quick add on screens without the inline field: ⌘K / Ctrl+K opens it. It stays open after
 * adding, so several can go in one after another; Escape closes it.
 */
export function QuickAddDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent closeLabel={t('nav.close')}>
        <DialogHeader>
          <DialogTitle>{t('quickAdd.label')}</DialogTitle>
          <DialogDescription>{t('quickAdd.dialogDescription')}</DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so every opening starts empty. */}
        {props.open && (
          <QuickAddForm variant="dialog" autoFocus onLeave={() => props.onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
