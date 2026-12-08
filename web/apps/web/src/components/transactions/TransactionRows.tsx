import type { Account, Category, ListItem, Transaction } from '@pillowfund/core';
import { ArrowLeftRight } from 'lucide-react';
import { useFormatMoney } from '@/app/format';
import { Chip } from '@/components/Chip';
import { useTransferText } from '@/components/useTransferText';
import { cn } from '@/lib/utils';

/*
 * What a row shows, laid out to sit in a flex row; the caller gives the element (a list item,
 * or a button). The line under the title is `meta`, then with `showNote` the note if there is
 * one. `amountColumn` gives amounts a fixed width, so they line up down a long list.
 */

interface RowOptions {
  meta: string;
  showNote?: boolean;
  amountColumn?: boolean;
}

const metaLine = (options: RowOptions, note: string | undefined) =>
  options.showNote && note ? `${options.meta} · ${note}` : options.meta;

/** Payee, the line under it, the category and the amount in its account's currency. */
export function TransactionRow(
  props: {
    transaction: Transaction;
    accounts: ReadonlyMap<string, Account>;
    categories: ReadonlyMap<string, Category>;
  } & RowOptions,
) {
  const money = useFormatMoney();
  const { transaction } = props;
  const account = props.accounts.get(transaction.accountId);
  const category = transaction.categoryId
    ? props.categories.get(transaction.categoryId)
    : undefined;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold">{transaction.payee}</span>
        <span className="mt-0.5 block truncate text-small text-muted-foreground">
          {metaLine(props, transaction.note)}
        </span>
      </span>
      {category && <Chip className="hidden sm:inline">{category.name}</Chip>}
      <span
        className={cn(
          'shrink-0 text-right text-body font-semibold tabular-nums',
          props.amountColumn && 'w-28',
          transaction.amount > 0 && 'text-income',
        )}
      >
        {account && money(transaction.amount, account.currency, { sign: 'always' })}
      </span>
    </>
  );
}

/** The arrow, "Swedbank card → Monobank" or "Transfer to Monobank", and one or both amounts. */
export function TransferRow(
  props: {
    item: Extract<ListItem, { kind: 'transfer' }>;
    accounts: ReadonlyMap<string, Account>;
  } & RowOptions,
) {
  const transferText = useTransferText(props.accounts);
  const { title, amounts } = transferText(props.item);
  const note = props.item.shown.find((side) => side.note)?.note;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-body font-semibold">
          <ArrowLeftRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{title}</span>
        </span>
        <span className="mt-0.5 block truncate text-small text-muted-foreground">
          {metaLine(props, note)}
        </span>
      </span>
      <span
        className={cn(
          'shrink-0 text-right text-body font-semibold tabular-nums',
          props.amountColumn && 'min-w-28',
        )}
      >
        {amounts.map((amount) => (
          <span key={amount} className="block">
            {amount}
          </span>
        ))}
      </span>
    </>
  );
}
