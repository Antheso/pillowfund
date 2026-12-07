import { addAccount, savedView } from './app';
import { expect, test } from './test';

test.beforeEach(async ({ page }) => {
  await addAccount(page, { name: 'Card', balance: '100' });
});

test('adds from the field on Home, and Undo takes it back', async ({ page }) => {
  const before = await savedView(page);
  await page.goto('/');
  const field = page.getByLabel('Quick add');
  await field.fill('12.50 coffee');
  await field.press('Enter');

  await expect(page.getByRole('status')).toHaveText('Added −€12.50, Coffee');
  await expect(page.getByRole('main').getByText('Coffee', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('status')).toHaveText('Removed −€12.50, Coffee');
  await expect(page.getByRole('heading', { name: 'Bring in your history' })).toBeVisible();
  expect(await savedView(page)).toEqual(before);
});

test('adds from the shortcut dialog on another screen, and Undo takes it back', async ({
  page,
}) => {
  const before = await savedView(page);
  await page.goto('/transactions');
  await expect(page.getByRole('heading', { level: 1, name: 'Transactions' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+K');
  const dialog = page.getByRole('dialog', { name: 'Quick add' });
  await expect(dialog.getByLabel('Quick add')).toBeFocused();
  await page.keyboard.type('7 taxi');
  await page.keyboard.press('Enter');

  await expect(dialog.getByRole('status')).toHaveText('Added −€7.00, Taxi');
  await expect(page.getByRole('main').getByText('Taxi', { exact: true })).toBeVisible();

  await dialog.getByRole('button', { name: 'Undo' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Removed −€7.00, Taxi');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('main').getByText('No transactions this month yet.')).toBeVisible();
  expect(await savedView(page)).toEqual(before);
});
