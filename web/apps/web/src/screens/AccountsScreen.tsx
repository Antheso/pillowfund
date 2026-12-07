import {
  accountBalance,
  accountDeletion,
  type Account,
  type AccountDeletion,
} from '@pillowfund/core';
import { Archive, ArchiveRestore, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '@/app/format';
import { AccountDialog } from '@/components/accounts/AccountDialog';
import { DeleteAccountDialog } from '@/components/accounts/DeleteAccountDialog';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { useToast } from '@/components/toast/toastContext';
import { focusRow, useFocusAfterChange } from '@/components/useFocusAfterChange';
import { Button } from '@/components/ui/button';
import { useCollection, useRecordWriter, useSettings } from '@/data/queries';
import { ImportWizard } from './import/ImportWizard';
import { PageTitle } from './PageTitle';

/**
 * Accounts: the list with balances, adding, editing and archiving one, and importing a bank's
 * CSV. Only archived accounts can be deleted, so deleting always takes two deliberate steps.
 */
export function AccountsScreen() {
  const { t } = useTranslation();
  const allAccounts = useCollection('accounts').toSorted((a, b) => a.name.localeCompare(b.name));
  const transactions = useCollection('transactions');
  const accounts = allAccounts.filter((account) => !account.archived);
  const archived = allAccounts.filter((account) => account.archived);
  const writer = useRecordWriter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  // The account stays set while a dialog closes, so its text doesn't change mid-animation.
  const [editing, setEditing] = useState<{ open: boolean; account?: Account }>({ open: false });
  const [deleting, setDeleting] = useState<{
    open: boolean;
    account?: Account;
    deletion?: AccountDeletion;
  }>({ open: false });
  const [importing, setImporting] = useState(false);
  const title = t('nav.accounts');
  const archivedId = useId();
  const titleHeading = useRef<HTMLHeadingElement>(null);
  const archivedHeading = useRef<HTMLHeadingElement>(null);
  const focusAfter = useFocusAfterChange();
  // When the archived list empties, its heading goes too.
  const headingFallback = () => archivedHeading.current ?? titleHeading.current;

  const setArchived = async (account: Account, archived: boolean) => {
    const undo = await focusAfter(account.id, headingFallback, () =>
      writer.write({ save: { accounts: [{ ...account, archived }] } }),
    );
    toast({
      message: t(archived ? 'toast.accountArchived' : 'toast.accountUnarchived', {
        name: account.name,
      }),
      action: { label: t('toast.undo'), run: () => writer.write(undo) },
    });
  };

  const deleteAccount = async () => {
    const { account, deletion } = deleting;
    if (!account || !deletion) return;
    setDeleting((current) => ({ ...current, open: false }));
    const undo = await focusAfter(account.id, headingFallback, () =>
      writer.write({
        save: { transactions: deletion.save },
        remove: { transactions: deletion.remove, accounts: [account.id] },
      }),
    );
    toast({
      message: t('toast.accountDeleted', { name: account.name }),
      action: {
        label: t('toast.undo'),
        run: () => writer.write(undo),
      },
    });
  };

  return (
    <>
      <PageTitle page={title} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={titleHeading} tabIndex={-1} className="text-page font-bold outline-none">
          {title}
        </h1>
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
        <AccountList
          accounts={accounts}
          actions={(account) => (
            <>
              <IconButton
                label={t('accounts.edit', { name: account.name })}
                onClick={() => setEditing({ open: true, account })}
              >
                <Pencil aria-hidden="true" />
              </IconButton>
              <IconButton
                label={t('accounts.archive', { name: account.name })}
                onClick={() => void setArchived(account, true)}
              >
                <Archive aria-hidden="true" />
              </IconButton>
            </>
          )}
        />
      )}

      {archived.length > 0 && (
        <section className="mt-10" aria-labelledby={archivedId}>
          <h2
            id={archivedId}
            ref={archivedHeading}
            tabIndex={-1}
            className="text-title font-bold outline-none"
          >
            {t('accounts.archived')}
          </h2>
          <AccountList
            accounts={archived}
            actions={(account) => (
              <>
                <IconButton
                  label={t('accounts.unarchive', { name: account.name })}
                  onClick={() => void setArchived(account, false)}
                >
                  <ArchiveRestore aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={t('accounts.delete', { name: account.name })}
                  onClick={() =>
                    setDeleting({
                      open: true,
                      account,
                      deletion: accountDeletion(account, transactions),
                    })
                  }
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              </>
            )}
          />
        </section>
      )}

      <AccountDialog open={adding} onOpenChange={setAdding} />
      <AccountDialog
        open={editing.open}
        account={editing.account}
        onOpenChange={(open) => setEditing((current) => ({ ...current, open }))}
      />
      <DeleteAccountDialog
        open={deleting.open}
        account={deleting.account}
        deletion={deleting.deletion}
        onOpenChange={(open) => setDeleting((current) => ({ ...current, open }))}
        onDelete={() => void deleteAccount()}
        focusFallback={headingFallback}
      />
      <ImportWizard open={importing} onOpenChange={setImporting} />
    </>
  );
}

function AccountList(props: {
  accounts: readonly Account[];
  actions: (account: Account) => ReactNode;
}) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const settings = useSettings();
  const transactions = useCollection('transactions');
  return (
    <Card className="mt-6 max-w-2xl p-0">
      <ul>
        {props.accounts.map((account) => (
          <li
            key={account.id}
            {...focusRow(account.id)}
            className="flex items-center gap-3 border-b border-border py-3 pr-2 pl-6 last:border-b-0"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-body font-semibold">{account.name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted-foreground">
                {t(`accountTypes.${account.type}`)}
                {account.currency !== settings.mainCurrency && (
                  <span
                    className="rounded-full bg-secondary px-2 py-px text-caption text-secondary-foreground"
                    title={t('accounts.otherCurrency')}
                  >
                    {account.currency}
                  </span>
                )}
              </p>
            </div>
            <span className="text-body font-semibold whitespace-nowrap tabular-nums">
              {money(accountBalance(account, transactions), account.currency)}
            </span>
            <div className="flex">{props.actions(account)}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
