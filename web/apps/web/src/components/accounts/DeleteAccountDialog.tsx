import type { Account, AccountDeletion } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
}) {
  const { t } = useTranslation();
  const { account, deletion } = props;
  const transfers = deletion !== undefined && deletion.save.length > 0;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        closeLabel={t('nav.close')}
        // Without transfers, the question says it all.
        {...(!transfers && { 'aria-describedby': undefined })}
      >
        {account && deletion && (
          <>
            <DialogHeader>
              <DialogTitle className="pr-6">
                {deletion.remove.length > 0
                  ? t('accounts.deleteQuestion', {
                      name: account.name,
                      count: deletion.remove.length,
                    })
                  : t('accounts.deleteEmptyQuestion', { name: account.name })}
              </DialogTitle>
              {transfers && <DialogDescription>{t('accounts.deleteTransfers')}</DialogDescription>}
            </DialogHeader>
            <DialogFooter>
              {/* Focus lands on the safe choice. */}
              <Button
                type="button"
                variant="outline"
                autoFocus
                onClick={() => props.onOpenChange(false)}
              >
                {t('accounts.deleteNo')}
              </Button>
              <Button type="button" variant="destructive" onClick={props.onDelete}>
                {t('accounts.deleteYes')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
