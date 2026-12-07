import type { Page } from '@playwright/test';
import { expect } from './test';

/** Adds an account on the Accounts screen, as a person would. */
export async function addAccount(page: Page, account: { name: string; balance: string }) {
  await page.goto('/accounts');
  await page.getByRole('main').getByRole('button', { name: 'Add account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add account' });
  await dialog.getByLabel('Name').fill(account.name);
  await dialog.getByLabel('Balance right now').fill(account.balance);
  await dialog.getByRole('button', { name: 'Add account' }).click();
  await expect(dialog).toBeHidden();
}

/** Adds money out with the transaction editor, from the Transactions screen. */
export async function addTransaction(
  page: Page,
  transaction: { account: string; amount: string; payee: string },
) {
  const editor = await openEditor(page);
  await editor.getByLabel('Account').selectOption({ label: transaction.account });
  await editor.getByLabel(/^Amount/).fill(transaction.amount);
  await editor.getByLabel('Payee').fill(transaction.payee);
  await editor.getByRole('button', { name: 'Add transaction' }).click();
  await expect(editor).toBeHidden();
}

/** Adds a transfer between two accounts in the same currency, from the Transactions screen. */
export async function addTransfer(
  page: Page,
  transfer: { from: string; to: string; amount: string },
) {
  const editor = await openEditor(page);
  await editor.getByRole('radio', { name: 'Transfer' }).click();
  await editor.getByLabel('From').selectOption({ label: transfer.from });
  await editor.getByLabel('To').selectOption({ label: transfer.to });
  await editor.getByLabel(/^Amount/).fill(transfer.amount);
  await editor.getByRole('button', { name: 'Add transaction' }).click();
  await expect(editor).toBeHidden();
}

async function openEditor(page: Page) {
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  return page.getByRole('dialog', { name: 'Add transaction' });
}

/**
 * Everything the Accounts and Transactions screens show (accounts, balances, this month's
 * transactions and totals), each read after a reload, so it comes from what's stored rather
 * than from what the screens had in memory. Compare two of these to check that Undo put
 * everything back. Ends on the screen it started from, freshly loaded.
 */
export async function savedView(page: Page) {
  const start = page.url();
  const read = async (path: string, title: string) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    return page.getByRole('main').innerText();
  };
  const view = {
    accounts: await read('/accounts', 'Accounts'),
    transactions: await read('/transactions', 'Transactions'),
  };
  await page.goto(start);
  return view;
}
