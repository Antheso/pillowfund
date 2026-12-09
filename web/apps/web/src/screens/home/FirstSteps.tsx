import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { loadImportWizard } from '@/app/lazyModules';
import { AccountDialog } from '@/components/accounts/AccountDialog';
import { Card } from '@/components/Card';
import { DownloadBoundary, DownloadFailedText } from '@/components/DownloadFailed';
import { Mascot } from '@/components/layout/Logo';
import { ResponsiveDialog } from '@/components/ResponsiveDialog';
import { Button } from '@/components/ui/button';
import type { FocusFallback } from '@/components/useReturnFocus';

// Not downloaded with Home, since most visits never import: it comes once the app is idle.
const ImportWizard = lazy(() => loadImportWizard().then((wizard) => ({ default: wizard })));

/**
 * Home before the first transaction (docs/mockups/HomeEmpty.dc.html): an invitation in place
 * of Recent, and a budgets prompt. Without an account yet, the invitation is to add one;
 * with one, to import a CSV. The sync card joins in build step 10.
 */
export function FirstSteps({
  hasAccount,
  focusFallback,
}: {
  hasAccount: boolean;
  /** Where focus goes after a dialog here closes, since the button that opened it may change. */
  focusFallback: FocusFallback;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  // Stays mounted after the first open, so the dialog can animate closed.
  const [wizardMounted, setWizardMounted] = useState(false);

  return (
    <>
      <Card className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <Mascot on="card" className="size-14 shrink-0" />
        <div>
          <h2 className="text-heading font-bold">
            {hasAccount ? t('home.empty.historyTitle') : t('home.empty.accountTitle')}
          </h2>
          <p className="mt-2 max-w-prose text-body text-muted-foreground">
            {hasAccount ? t('home.empty.historyText') : t('home.empty.accountText')}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            {hasAccount ? (
              <Button
                onClick={() => {
                  setWizardMounted(true);
                  setImporting(true);
                }}
              >
                {t('import.openFirst')}
              </Button>
            ) : (
              <Button onClick={() => setAdding(true)}>{t('accounts.add')}</Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="max-w-xl">
        <h2 className="text-title font-bold">{t('home.budgets')}</h2>
        <p className="mt-2 text-body text-muted-foreground">{t('home.empty.budgetsText')}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/budgets">{t('home.empty.setBudgets')}</Link>
        </Button>
      </Card>

      <AccountDialog open={adding} onOpenChange={setAdding} focusFallback={focusFallback} />
      {wizardMounted && (
        <DownloadBoundary
          fallback={
            <ResponsiveDialog
              open={importing}
              onOpenChange={setImporting}
              wide="dialog"
              title={t('errors.downloadFailed.title')}
              focusFallback={focusFallback}
            >
              <DownloadFailedText />
            </ResponsiveDialog>
          }
        >
          <Suspense fallback={null}>
            <ImportWizard
              open={importing}
              onOpenChange={setImporting}
              focusFallback={focusFallback}
            />
          </Suspense>
        </DownloadBoundary>
      )}
    </>
  );
}
