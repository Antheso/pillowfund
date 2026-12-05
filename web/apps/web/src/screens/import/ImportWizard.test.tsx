import type { Account, Storage, Transaction } from '@pillowfund/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';
import {
  csvFile,
  revolutCsv,
  revolutPlnCsv,
  revolutTwoPartsCsv,
  revolutUahCsv,
  unknownCsv,
} from './testFiles';

const account = (id: string, name: string, currency: Account['currency']): Account => ({
  id,
  name,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});

const seed = (transactions: Transaction[] = []) =>
  async function (storage: Storage) {
    await storage.collection('accounts').putMany([account('revolut', 'Revolut', 'EUR')]);
    await storage.collection('transactions').putMany(transactions);
  };

async function openWizard(transactions?: Transaction[]) {
  const app = await renderApp('/accounts', { seed: seed(transactions) });
  await app.user.click(screen.getByRole('button', { name: 'Import' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Import transactions' }));
  const upload = async (text: string, name?: string) => {
    await app.user.upload(dialog.getByLabelText('Choose file'), csvFile(text, name));
  };
  return { ...app, dialog, upload };
}

describe('Import wizard: Upload', () => {
  it('reads a recognized file and goes straight to Review', async () => {
    const { user, dialog, upload } = await openWizard();
    expect(dialog.getByLabelText('Import into')).toHaveValue('revolut');
    await upload(revolutCsv);
    expect(await dialog.findByText('statement.csv · 3 rows')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText('2 new')).toBeInTheDocument();
    const steps = within(dialog.getByRole('list', { name: 'Import steps' }));
    expect(steps.getByText(/Review/)).toHaveAttribute('aria-current', 'step');
    expect(steps.getByText(/Map columns/)).toHaveTextContent('not needed');
  });

  it('closes at once with no file, and asks first once there is one', async () => {
    const { user, dialog } = await openWizard();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Import' }));
    const again = within(screen.getByRole('dialog', { name: 'Import transactions' }));
    await user.upload(again.getByLabelText('Choose file'), csvFile(revolutCsv));
    await again.findByText('statement.csv · 3 rows');
    await user.click(again.getByRole('button', { name: 'Cancel' }));
    const question = within(again.getByRole('group', { name: 'Discard this import?' }));
    expect(question.getByRole('button', { name: 'Keep importing' })).toHaveFocus();
    await user.click(question.getByRole('button', { name: 'Keep importing' }));
    expect(again.getByText('statement.csv · 3 rows')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await user.click(again.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stops at a currency Pillowfund does not support, naming it', async () => {
    const { dialog, upload } = await openWizard();
    await upload(revolutPlnCsv);
    expect(
      await dialog.findByText(
        'This file is in Polish Zloty. Pillowfund supports euros and hryvnias for now.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Continue' })).toBeDisabled();
  });

  it('offers an account in the file currency when the chosen one differs', async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(revolutUahCsv);
    expect(
      await dialog.findByText(
        'This file is in Ukrainian Hryvnia, and Revolut is in Euro. Import it into an account in Ukrainian Hryvnia instead.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Continue' })).toBeDisabled();

    await user.click(dialog.getByRole('button', { name: 'Create a Ukrainian Hryvnia account' }));
    const form = within(screen.getByRole('dialog', { name: 'Add account' }));
    expect(form.getByLabelText('Currency')).toHaveValue('UAH');
    await user.type(form.getByLabelText('Name'), 'Hryvnia card');
    await user.click(form.getByRole('button', { name: 'Add account' }));

    const [added] = (await storage.collection('accounts').getAll()).filter(
      (stored) => stored.currency === 'UAH',
    );
    expect(dialog.getByLabelText('Import into')).toHaveValue(added?.id);
    expect(dialog.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('asks which part of a file with several goes into the account', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(revolutTwoPartsCsv);
    const part = await dialog.findByLabelText('Which part of the file goes into Revolut?');
    expect(part).toHaveValue('Current');
    await user.selectOptions(part, 'Savings');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText('From EUR Current')).toBeInTheDocument();
    expect(dialog.queryByText('To EUR Savings')).not.toBeInTheDocument();
  });

  it('explains a file that is not a CSV', async () => {
    const { dialog, upload } = await openWizard();
    await upload('PK\u0000\u0003binary');
    expect(
      await dialog.findByText(
        "This doesn't look like a CSV file. Most banks offer CSV next to PDF and Excel.",
      ),
    ).toBeInTheDocument();
  });
});

describe('Import wizard: Map columns', () => {
  it('guesses the columns of an unknown file, and remembers them for next time', async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(unknownCsv, 'my-bank_2026-11.csv');
    expect(
      await dialog.findByText("This format is new to us. Next, you'll match its columns once."),
    ).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Continue' }));

    expect(await dialog.findByLabelText('Date')).toHaveDisplayValue('Data · 29.11.2026');
    expect(dialog.getByLabelText('Amount')).toHaveDisplayValue('Suma · -4,80');
    expect(dialog.getByLabelText('Payee')).toHaveDisplayValue('Gavėjas · Duonos namai');
    expect(dialog.getByLabelText('Decimal separator')).toHaveDisplayValue('Comma (24,80)');
    expect(dialog.getByRole('columnheader', { name: /^Suma\s*→ Amount$/ })).toBeInTheDocument();
    expect(dialog.getByText('−€4.80')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText('3 new')).toBeInTheDocument();
    const [preset] = await storage.collection('importPresets').getAll();
    expect(preset).toMatchObject({
      name: 'my-bank',
      header: ['Data', 'Gavėjas', 'Suma', 'Paskirtis'],
      columns: { date: 0, payee: 1, amount: 2 },
      decimalSeparator: ',',
    });

    await user.click(dialog.getByRole('button', { name: 'Back' }));
    await user.click(dialog.getByRole('button', { name: 'Back' }));
    await user.upload(dialog.getByLabelText('Choose another file'), csvFile(unknownCsv));
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText('3 new')).toBeInTheDocument();
    const steps = within(dialog.getByRole('list', { name: 'Import steps' }));
    expect(steps.getByText(/Map columns/)).toHaveTextContent('not needed');
  });

  it('shows a wrong decimal separator in the preview right away', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(unknownCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.selectOptions(await dialog.findByLabelText('Decimal separator'), 'Dot (24.80)');
    expect(dialog.getByText('−€480.00')).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText('Decimal separator'), 'Comma (24,80)');
    expect(dialog.getByText('−€4.80')).toBeInTheDocument();
  });

  it('asks for a missing column, and explains when no row can be read', async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(unknownCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.selectOptions(await dialog.findByLabelText('Payee'), 'Choose…');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(dialog.getByLabelText('Payee')).toHaveAccessibleDescription('Choose a column');
    expect(dialog.getByLabelText('Payee')).toHaveFocus();

    await user.selectOptions(dialog.getByLabelText('Payee'), 'Gavėjas · Duonos namai');
    await user.selectOptions(dialog.getByLabelText('Date format'), 'YYYY-MM-DD');
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'None of the rows could be read. Check the date format and decimal separator.',
    );
    expect(await storage.collection('importPresets').getAll()).toEqual([]);
  });
});

describe('Import wizard: Review', () => {
  it('imports the ticked rows under one import ID, and Undo takes them back', async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(revolutCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.click(await dialog.findByRole('button', { name: 'Import 2 transactions' }));

    expect(await screen.findByText('Imported 2 transactions')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const saved = await storage.collection('transactions').getAll();
    expect(saved.map((transaction) => transaction.payee).sort()).toEqual([
      'Coffee Corner',
      'Green Grocer',
    ]);
    expect(new Set(saved.map((transaction) => transaction.importId)).size).toBe(1);
    expect(saved.every((transaction) => transaction.importHash)).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => {
      expect(await storage.collection('transactions').getAll()).toEqual([]);
    });
  });

  it('skips rows already imported', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(revolutCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.click(await dialog.findByRole('button', { name: 'Import 2 transactions' }));
    await screen.findByText('Imported 2 transactions');

    await user.click(screen.getByRole('button', { name: 'Import' }));
    const again = within(screen.getByRole('dialog', { name: 'Import transactions' }));
    await user.upload(again.getByLabelText('Choose file'), csvFile(revolutCsv));
    await user.click(again.getByRole('button', { name: 'Continue' }));
    expect(await again.findByText('2 look like duplicates, skipped')).toBeInTheDocument();
    expect(again.getAllByText(/Already in Pillowfund/)).toHaveLength(2);
    expect(again.getByRole('button', { name: 'Import 0 transactions' })).toBeDisabled();
  });

  it('counts only the ticked rows', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(revolutCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.click(await dialog.findByRole('checkbox', { name: /^Include Green Grocer/ }));
    expect(dialog.getByRole('button', { name: 'Import 1 transaction' })).toBeEnabled();
  });

  it('leaves out a row that looks like one entered by hand', async () => {
    const byHand: Transaction = {
      id: 'coffee',
      accountId: 'revolut',
      date: '2026-11-01',
      amount: -320,
      payee: 'Coffee',
      categoryId: null,
    };
    const { user, dialog, upload } = await openWizard([byHand]);
    await upload(revolutCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(await dialog.findByText(/Looks like one you added/)).toBeInTheDocument();
    expect(dialog.getByRole('checkbox', { name: /^Include Coffee Corner/ })).not.toBeChecked();
    expect(dialog.getByRole('button', { name: 'Import 1 transaction' })).toBeEnabled();
  });
});

describe('Import wizard: leaving', () => {
  it('asks before navigating away with a file loaded', async () => {
    const { dialog, upload, router, user } = await openWizard();
    await upload(revolutCsv);
    await dialog.findByText('statement.csv · 3 rows');

    void router.navigate('/transactions');
    const question = within(await dialog.findByRole('group', { name: 'Discard this import?' }));
    await user.click(question.getByRole('button', { name: 'Keep importing' }));
    expect(router.state.location.pathname).toBe('/accounts');

    void router.navigate('/transactions');
    await user.click(await dialog.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/transactions'));
  });
});
