import type { Account, ListItem, Transaction } from '@pillowfund/core';
import { useTranslation } from 'react-i18next';
import { useFormatMoney } from '@/app/format';

type TransferItem = Extract<ListItem, { kind: 'transfer' }>;

/**
 * Title and amounts for a transfer row: "Swedbank card → Monobank" with both amounts when
 * both sides are shown, "Transfer to Monobank" with this side's amount when only one is.
 */
export function useTransferText(accounts: ReadonlyMap<string, Account>) {
  const { t } = useTranslation();
  const money = useFormatMoney();
  const accountOf = (side: Transaction | undefined) =>
    side ? accounts.get(side.accountId) : undefined;

  return (item: TransferItem): { title: string; amounts: string[] } => {
    const fromAccount = accountOf(item.from);
    const toAccount = accountOf(item.to);
    if (item.shown.length === 2 && item.from && item.to && fromAccount && toAccount) {
      return {
        title: `${fromAccount.name} → ${toAccount.name}`,
        amounts:
          fromAccount.currency === toAccount.currency
            ? [money(-item.from.amount, fromAccount.currency)]
            : [
                money(item.from.amount, fromAccount.currency, { sign: 'always' }),
                money(item.to.amount, toAccount.currency, { sign: 'always' }),
              ],
      };
    }
    const [side] = item.shown as [Transaction];
    const sending = side.amount < 0;
    const other = sending ? toAccount : fromAccount;
    const own = accountOf(side);
    return {
      title: other
        ? t(sending ? 'transactions.transferTo' : 'transactions.transferFrom', {
            account: other.name,
          })
        : t('transactions.transfer'),
      amounts: own ? [money(side.amount, own.currency, { sign: 'always' })] : [],
    };
  };
}
