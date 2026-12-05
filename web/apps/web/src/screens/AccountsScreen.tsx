import { accountBalance } from '@pillowfund/core';
import { FileUp, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '@/app/format';
import { AddAccountDialog } from '@/components/accounts/AddAccountDialog';
import { Card } from '@/components/Card';
import { Button } from '@/components/ui/button';
import { useCollection, useSettings } from '@/data/queries';
import { ImportWizard } from './import/ImportWizard';
import { PageTitle } from './PageTitle';

/**
 * Accounts, for now: the list with balances, adding one, and importing a bank's CSV. Editing
 * and archiving come in build step 7.
 */
export function AccountsScreen() {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const settings = useSettings();
  const accounts = useCollection('accounts').filter((account) => !account.archived);
  const transactions = useCollection('transactions');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const title = t('nav.accounts');

  return (
    <>
      <PageTitle page={title} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-page font-bold">{title}</h1>
        <div className="flex flex-wrap gap-3">
          {accounts.length > 0 && (
            <Button variant="outline" onClick={() => setImporting(true)}>
              <FileUp aria-hidden="true" />
              {t('import.open')}
            </Button>
          )}
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" />
            {t('accounts.add')}
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <p className="mt-6 text-body text-muted-foreground">{t('accounts.empty')}</p>
      ) : (
        <Card className="mt-6 max-w-2xl p-0">
          <ul>
            {accounts
              .toSorted((a, b) => a.name.localeCompare(b.name))
              .map((account) => (
                <li
                  key={account.id}
                  className="flex items-center gap-4 border-b border-border px-6 py-4 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-semibold">{account.name}</p>
                    <p className="mt-0.5 text-small text-muted-foreground">
                      {t(`accountTypes.${account.type}`)}
                    </p>
                  </div>
                  {account.currency !== settings.mainCurrency && (
                    <span
                      className="rounded-full bg-secondary px-2.5 py-0.5 text-caption text-secondary-foreground"
                      title={t('accounts.otherCurrency')}
                    >
                      {account.currency}
                    </span>
                  )}
                  <span className="text-body font-semibold tabular-nums">
                    {money(accountBalance(account, transactions), account.currency)}
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <AddAccountDialog open={adding} onOpenChange={setAdding} />
      <ImportWizard open={importing} onOpenChange={setImporting} />
    </>
  );
}
