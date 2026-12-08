import { addAccount, addTransaction, addTransfer, savedView } from './app';
import { expect, test } from './test';

test('adds, edits and deletes a transaction, and Undo brings it back', async ({ page }) => {
  await addAccount(page, { name: 'Card', balance: '100' });
  await addTransaction(page, { account: 'Card', amount: '7.40', payee: 'Bakery' });
  const row = page.getByRole('button', { name: /^Bakery/ });
  await expect(row).toContainText('−€7.40');

  await row.click();
  const editor = page.getByRole('dialog', { name: 'Edit transaction' });
  await editor.getByLabel(/^Amount/).fill('8.10');
  await editor.getByLabel('Category').selectOption({ label: 'Eating out' });
  await editor.getByLabel('Note').fill('croissants');
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toBeHidden();
  await expect(row).toContainText('−€8.10');
  await expect(row).toContainText('Eating out');
  const edited = await savedView(page);

  await row.click();
  await editor.getByRole('button', { name: 'Delete' }).click();
  await editor
    .getByRole('group', { name: 'Delete this transaction?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('Transaction deleted', { exact: true })).toBeVisible();
  await expect(row).toBeHidden();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row).toBeVisible();
  expect(await savedView(page)).toEqual(edited);
});

test('adds, edits and deletes a transfer, and Undo brings it back', async ({ page }) => {
  await addAccount(page, { name: 'Card', balance: '100' });
  await addAccount(page, { name: 'Savings', balance: '0' });
  await addTransfer(page, { from: 'Card', to: 'Savings', amount: '50' });
  const row = page.getByRole('button', { name: /^Card → Savings/ });
  await expect(row).toContainText('€50.00');

  await row.click();
  const editor = page.getByRole('dialog', { name: 'Edit transaction' });
  await editor.getByLabel(/^Amount/).fill('60');
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toBeHidden();
  await expect(row).toContainText('€60.00');
  const edited = await savedView(page);

  await row.click();
  await editor.getByRole('button', { name: 'Delete' }).click();
  await editor
    .getByRole('group', { name: 'Delete this transfer from both accounts?' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await expect(page.getByText('Transfer deleted', { exact: true })).toBeVisible();
  await expect(row).toBeHidden();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(row).toBeVisible();
  expect(await savedView(page)).toEqual(edited);
});

test.describe('on a phone', () => {
  const screen = { width: 390, height: 844 };
  test.use({ viewport: screen });

  test('adds an account and a transaction in full-screen sheets, goes by the bottom tabs, and Undo brings back a delete', async ({
    page,
  }) => {
    await page.goto('/accounts');
    await page.getByRole('main').getByRole('button', { name: 'Add account' }).click();
    const form = page.getByRole('dialog', { name: 'Add account' });
    await expect.poll(() => form.boundingBox()).toEqual({ x: 0, y: 0, ...screen });
    await form.getByLabel('Name').fill('Card');
    await form.getByLabel('Balance right now').fill('100');
    await form.getByRole('button', { name: 'Add account' }).click();
    await expect(form).toBeHidden();

    await page.goto('/');
    const tabs = page.getByRole('navigation', { name: 'Main' });
    await expect(tabs.getByRole('button', { name: 'More' })).toBeVisible();
    await tabs.getByRole('link', { name: 'Transactions' }).click();

    await page.getByRole('button', { name: 'Add transaction' }).click();
    const editor = page.getByRole('dialog', { name: 'Add transaction' });
    await expect.poll(() => editor.boundingBox()).toEqual({ x: 0, y: 0, ...screen });
    await editor.getByLabel(/^Amount/).fill('3.20');
    await editor.getByLabel('Payee').fill('Coffee');
    await editor.getByRole('button', { name: 'Add transaction' }).click();
    await expect(editor).toBeHidden();
    const row = page.getByRole('button', { name: /^Coffee/ });
    await expect(row).toContainText('−€3.20');
    const added = await savedView(page);

    await row.click();
    const edit = page.getByRole('dialog', { name: 'Edit transaction' });
    await edit.getByRole('button', { name: 'Delete' }).click();
    await edit
      .getByRole('group', { name: 'Delete this transaction?' })
      .getByRole('button', { name: 'Delete' })
      .click();
    await expect(row).toBeHidden();

    // The toast sits above the tabs; clicking fails if anything covers it.
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toBeVisible();
    expect(await savedView(page)).toEqual(added);
  });
});
