import type { Page } from '@playwright/test';
import { addAccount, addTransaction, addTransfer, savedView } from './app';
import { expect, test } from './test';

test.beforeEach(async ({ page }) => {
  await addAccount(page, { name: 'Card', balance: '100' });
  await addAccount(page, { name: 'Savings', balance: '0' });
});

const archived = (page: Page) => page.getByRole('region', { name: 'Archived' });

test('archives an account, and Undo brings it back', async ({ page }) => {
  const before = await savedView(page);
  await page.getByRole('button', { name: 'Archive Card' }).click();
  await expect(page.getByText('Card archived', { exact: true })).toBeVisible();
  await expect(archived(page).getByText('Card', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(archived(page)).toBeHidden();
  expect(await savedView(page)).toEqual(before);
});

test('unarchives an account, and Undo archives it again', async ({ page }) => {
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Archive Card' }).click();
  await expect(archived(page).getByText('Card', { exact: true })).toBeVisible();
  const before = await savedView(page);

  await page.getByRole('button', { name: 'Unarchive Card' }).click();
  await expect(page.getByText('Card is back in your accounts', { exact: true })).toBeVisible();
  await expect(archived(page)).toBeHidden();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(archived(page).getByText('Card', { exact: true })).toBeVisible();
  expect(await savedView(page)).toEqual(before);
});

test('deletes an archived account with its transactions, and Undo brings it all back', async ({
  page,
}) => {
  await addTransaction(page, { account: 'Card', amount: '4', payee: 'Bakery' });
  await addTransfer(page, { from: 'Card', to: 'Savings', amount: '50' });
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'Archive Card' }).click();
  await expect(archived(page).getByText('Card', { exact: true })).toBeVisible();
  const before = await savedView(page);

  await page.getByRole('button', { name: 'Delete Card' }).click();
  const question = page.getByRole('alertdialog', { name: 'Delete Card and its 2 transactions?' });
  await expect(question.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await question.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Card deleted', { exact: true })).toBeVisible();
  await expect(archived(page)).toBeHidden();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(archived(page).getByText('Card', { exact: true })).toBeVisible();
  expect(await savedView(page)).toEqual(before);
});
