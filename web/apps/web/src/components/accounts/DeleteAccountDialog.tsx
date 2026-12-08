import type { Account, AccountDeletion } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { FocusFallback } from '@/components/useReturnFocus';
import { DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * "Delete Revolut and its 4 transactions?", with "Keep it" focused. `deletion` is worked out
 * when Delete is pressed, so the question doesn't change while the records go.
 */
export function DeleteAccountDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account | undefined;
  deletion: AccountDeletion | undefined;
  onDelete: () => void;
  /** Where focus goes on close if the Delete button that opened it is gone. */
  focusFallback?: FocusFallback | undefined;
}) {
  const { t } = useTranslation();
  const { account, deletion } = props;
  const transfers = deletion !== undefined && deletion.save.length > 0;
  return (
    <AlertDialog open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogContent
        focusFallback={props.focusFallback}
        // Without transfers, the question says it all.
        {...(!transfers && { 'aria-describedby': undefined })}
      >
        {account && deletion && (
          <>
            <div className="flex flex-col gap-2">
              <AlertDialogTitle>
                {deletion.remove.length > 0
                  ? t('accounts.deleteQuestion', {
                      name: account.name,
                      count: deletion.remove.length,
                    })
                  : t('accounts.deleteEmptyQuestion', { name: account.name })}
              </AlertDialogTitle>
              {transfers && (
                <AlertDialogDescription>{t('accounts.deleteTransfers')}</AlertDialogDescription>
              )}
            </div>
            <DialogFooter>
              <AlertDialogCancel asChild>
                <Button type="button" variant="outline">
                  {t('accounts.deleteNo')}
                </Button>
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button type="button" variant="destructive" onClick={props.onDelete}>
                  {t('accounts.deleteYes')}
                </Button>
              </AlertDialogAction>
            </DialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
