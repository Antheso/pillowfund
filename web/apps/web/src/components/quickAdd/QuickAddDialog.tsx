import { useTranslation } from 'react-i18next';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import { QuickAddForm } from './QuickAddForm';

/**
 * Quick add on screens without the inline field: ⌘K / Ctrl+K opens it. It stays open after
 * adding, so several can go in one after another; Escape closes it.
 */
export function QuickAddDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      wide="dialog"
      title={t('quickAdd.label')}
      description={t('quickAdd.dialogDescription')}
    >
      {/* Mounted only while open, so every opening starts empty. */}
      {props.open && (
        <QuickAddForm variant="dialog" autoFocus onLeave={() => props.onOpenChange(false)} />
      )}
    </ResponsiveDialog>
  );
}
