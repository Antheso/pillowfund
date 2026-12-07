import { addAccount, savedView } from './app';
import { expect, test } from './test';

/** An invented Revolut export, ending today (`now` in test.ts) with the balance after the last row. */
const statement = `Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance
CARD_PAYMENT,Current,2026-11-16 08:15:02,2026-11-16 08:15:02,"UAB ""KAVOS NAMAI""",-3.2,0,EUR,COMPLETED,96.8
CARD_PAYMENT,Current,2026-11-17 18:00:00,2026-11-17 18:00:00,RIMI HYPER 01234 VILNIUS,-24.8,0,EUR,COMPLETED,72
TOPUP,Current,2026-11-18 09:00:00,2026-11-18 09:00:00,Darbdavys,1250,0,EUR,COMPLETED,1322
`;

test("imports a bank's file through Review, and Undo takes it all back", async ({ page }) => {
  await addAccount(page, { name: 'Revolut', balance: '100' });
  const before = await savedView(page);

  await page.getByRole('button', { name: 'Import' }).click();
  const wizard = page.getByRole('dialog', { name: 'Import transactions' });
  await wizard.getByLabel('Choose file').setInputFiles({
    name: 'revolut.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(statement),
  });
  await expect(wizard.getByText('revolut.csv · 3 rows')).toBeVisible();
  await wizard.getByRole('button', { name: 'Continue' }).click();

  // Review: the format was recognized, and the bank's text is cleaned up into names.
  const steps = wizard.getByRole('list', { name: 'Import steps' });
  await expect(steps.getByText(/Map columns/)).toContainText('not needed');
  for (const name of ['Kavos Namai', 'Rimi', 'Darbdavys']) {
    await expect(
      wizard.getByRole('checkbox', { name: new RegExp(`^Include ${name},`) }),
    ).toBeChecked();
  }
  await wizard.getByRole('checkbox', { name: "Use it as Revolut's starting balance" }).check();
  await wizard.getByRole('button', { name: 'Import 3 transactions' }).click();

  await expect(page.getByText('Imported 3 transactions', { exact: true })).toBeVisible();
  await expect(wizard).toBeHidden();
  await expect(page.getByRole('main').getByText('€1,322.00')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Transactions' })
    .click();
  for (const name of ['Kavos Namai', 'Rimi', 'Darbdavys']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toBeVisible();
  }

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('No transactions this month yet.')).toBeVisible();
  expect(await savedView(page)).toEqual(before);
});
