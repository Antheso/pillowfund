import type { Account } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { useFormatList } from '@/app/format';

/** One quiet line when some accounts are in another currency and not in the totals yet. */
export function UncountedNote({ accounts }: { accounts: readonly Account[] }) {
  const { t } = useTranslation();
  const formatList = useFormatList();
  if (accounts.length === 0) return null;
  return (
    <p className="text-small text-muted-foreground">
      {t('home.uncounted', {
        count: accounts.length,
        accounts: formatList(accounts.map((account) => account.name)),
      })}
    </p>
  );
}
