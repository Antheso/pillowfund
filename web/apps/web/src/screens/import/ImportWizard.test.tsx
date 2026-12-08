import { maxFileBytes, type Account, type Storage, type Transaction } from '@pillowfund/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';
import {
  csvFile,
  revolutCsv,
  revolutNamesCsv,
  revolutPlnCsv,
  revolutToHryvniaCsv,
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

const seed = (transactions: Transaction[] = [], others: Account[] = []) =>
  async function (storage: Storage) {
    await storage.write({
      save: { accounts: [account('revolut', 'Revolut', 'EUR'), ...others], transactions },
    });
  };

async function openWizard(transactions?: Transaction[], others?: Account[]) {
  const app = await renderApp('/accounts', { seed: seed(transactions, others) });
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

  it('refuses a file over the size limit without reading it', async () => {
    const { user, dialog } = await openWizard();
    const huge = csvFile(revolutCsv, 'year.csv');
    Object.defineProperty(huge, 'size', { value: maxFileBytes + 1 });
    huge.arrayBuffer = () => Promise.reject(new Error('read a file over the limit'));
    await user.upload(dialog.getByLabelText('Choose file'), huge);
    expect(
      await dialog.findByText(
        'This file is too big to import at once. Try exporting a shorter period.',
      ),
    ).toBeInTheDocument();
  });

  it('says something went wrong when the worker fails, and lets you choose again', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        onmessage: ((event: { data: unknown }) => void) | null = null;
        postMessage() {
          queueMicrotask(() => this.onmessage?.({ data: { ok: false } }));
        }
        terminate() {}
      },
    );
    try {
      const { dialog, upload } = await openWizard();
      await upload(revolutCsv);
      expect(
        await dialog.findByText('Something went wrong reading this file. Try choosing it again.'),
      ).toBeInTheDocument();
      expect(dialog.getByLabelText('Choose file')).toBeEnabled();
    } finally {
      vi.unstubAllGlobals();
    }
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
    expect(await dialog.findByDisplayValue('From EUR Current')).toBeInTheDocument();
    expect(dialog.queryByDisplayValue('To EUR Savings')).not.toBeInTheDocument();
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

  it("offers the file's balance as the starting point, and Undo puts the old one back", async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(revolutNamesCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    expect(
      await dialog.findByText(
        /^Your file says the balance at the end of 5 Nov.* was €1,305\.50\.$/,
      ),
    ).toBeInTheDocument();
    const use = dialog.getByRole('checkbox', { name: "Use it as Revolut's starting balance" });
    expect(use).not.toBeChecked();
    await user.click(use);
    await user.click(dialog.getByRole('button', { name: 'Import 5 transactions' }));

    await screen.findByText('Imported 5 transactions');
    expect(await storage.collection('accounts').get('revolut')).toMatchObject({
      openingBalance: 130550,
      openingDate: '2026-11-05',
    });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () =>
      expect(await storage.collection('accounts').get('revolut')).toMatchObject({
        openingBalance: 0,
        openingDate: '2026-01-01',
      }),
    );
  });

  it('leaves the starting point alone unless asked', async () => {
    const { user, dialog, upload, storage } = await openWizard();
    await upload(revolutNamesCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.click(await dialog.findByRole('button', { name: 'Import 5 transactions' }));
    await screen.findByText('Imported 5 transactions');
    expect(await storage.collection('accounts').get('revolut')).toMatchObject({
      openingBalance: 0,
      openingDate: '2026-01-01',
    });
  });

  it('offers no balance while a payment from before it is pending', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(revolutCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await dialog.findByText('2 new');
    expect(dialog.queryByText(/Your file says the balance/)).not.toBeInTheDocument();
  });

  it('offers no balance when the file has none', async () => {
    const { user, dialog, upload } = await openWizard();
    await upload(unknownCsv);
    await user.click(dialog.getByRole('button', { name: 'Continue' }));
    await user.click(await dialog.findByRole('button', { name: 'Continue' }));
    await dialog.findByText('3 new');
    expect(dialog.queryByText(/Your file says the balance/)).not.toBeInTheDocument();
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
      createdAt: '2026-01-01T00:00:00.000Z',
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

describe('Import wizard: payees and categories', () => {
  async function review() {
    const app = await openWizard();
    await app.upload(revolutNamesCsv);
    await app.user.click(app.dialog.getByRole('button', { name: 'Continue' }));
    await app.dialog.findByText('5 new');
    return app;
  }

  async function importAgain(user: Awaited<ReturnType<typeof renderApp>>['user']) {
    await user.click(screen.getByRole('button', { name: 'Import' }));
    const again = within(screen.getByRole('dialog', { name: 'Import transactions' }));
    await user.upload(again.getByLabelText('Choose file'), csvFile(revolutNamesCsv));
    await user.click(again.getByRole('button', { name: 'Continue' }));
    return again;
  }

  it('shows clean names and guessed categories', async () => {
    const { dialog } = await review();
    expect(dialog.getAllByDisplayValue('Kavos Namai')).toHaveLength(2);
    for (const select of dialog.getAllByLabelText('Category for Kavos Namai')) {
      expect(select).toHaveDisplayValue('Pick a category');
    }
    expect(dialog.getByLabelText('Category for Rimi')).toHaveDisplayValue('Groceries');
    expect(dialog.getByLabelText('Category for Green Grocer')).toHaveDisplayValue('Groceries');
    expect(dialog.getByText('3 need a category')).toBeInTheDocument();
  });

  it('offers only income categories for money in', async () => {
    const { dialog } = await review();
    const options = within(dialog.getByLabelText('Category for Darbdavys'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['Pick a category', 'Salary', 'Other income']);
  });

  it('filters the rows, and keeps a row in view while it is filled in', async () => {
    const { user, dialog } = await review();
    await user.click(dialog.getByRole('button', { name: '3 need a category' }));
    expect(dialog.getByLabelText('Show')).toHaveDisplayValue('Needs a category (3)');
    expect(dialog.getAllByDisplayValue('Kavos Namai')).toHaveLength(2);
    expect(dialog.getByDisplayValue('Darbdavys')).toBeInTheDocument();
    expect(dialog.queryByDisplayValue('Rimi')).not.toBeInTheDocument();

    const [kavos] = dialog.getAllByLabelText('Category for Kavos Namai');
    await user.selectOptions(kavos as HTMLElement, 'Eating out');
    expect(dialog.getAllByDisplayValue('Kavos Namai')).toHaveLength(2);
    await user.click(dialog.getByRole('button', { name: 'Refresh list' }));
    expect(dialog.queryByDisplayValue('Kavos Namai')).not.toBeInTheDocument();
    expect(dialog.getByDisplayValue('Darbdavys')).toBeInTheDocument();

    await user.selectOptions(dialog.getByLabelText('Category for Darbdavys'), 'Salary');
    await user.click(dialog.getByRole('button', { name: 'Refresh list' }));
    expect(dialog.getByText('No rows match right now.')).toBeInTheDocument();

    await user.selectOptions(dialog.getByLabelText('Show'), 'Groceries (2)');
    expect(dialog.getByDisplayValue('Rimi')).toBeInTheDocument();
    expect(dialog.getByDisplayValue('Green Grocer')).toBeInTheDocument();
    expect(dialog.queryByDisplayValue('Darbdavys')).not.toBeInTheDocument();
  });

  it('carries a rename and a category to rows with the same bank text, and the next import learns them', async () => {
    const { user, dialog, storage } = await review();
    const [first] = dialog.getAllByDisplayValue('Kavos Namai');
    await user.clear(first as HTMLElement);
    await user.type(first as HTMLElement, 'Kavos');
    expect(dialog.getAllByDisplayValue('Kavos')).toHaveLength(2);
    const [category] = dialog.getAllByLabelText('Category for Kavos');
    await user.selectOptions(category as HTMLElement, 'Eating out');
    for (const select of dialog.getAllByLabelText('Category for Kavos')) {
      expect(select).toHaveDisplayValue('Eating out');
    }

    await user.click(dialog.getByRole('button', { name: 'Import 5 transactions' }));
    await screen.findByText('Imported 5 transactions');
    const kavos = (await storage.collection('transactions').getAll()).filter(
      (transaction) => transaction.payee === 'Kavos',
    );
    expect(kavos.map((transaction) => transaction.categoryId)).toEqual([
      'default:eatingOut',
      'default:eatingOut',
    ]);
    expect(kavos.map((transaction) => transaction.bankText)).toEqual([
      'uab kavos namai',
      'uab kavos namai',
    ]);

    // The next file with the same bank text gets the name and category from these.
    const again = await importAgain(user);
    expect(await again.findAllByDisplayValue('Kavos')).toHaveLength(2);
    for (const select of again.getAllByLabelText('Category for Kavos')) {
      expect(select).toHaveDisplayValue('Eating out');
    }
  });

  it('forgets the names given in Review when the import is undone', async () => {
    const { user, dialog, storage } = await review();
    const [first] = dialog.getAllByDisplayValue('Kavos Namai');
    await user.clear(first as HTMLElement);
    await user.type(first as HTMLElement, 'Kavos');
    await user.click(dialog.getByRole('button', { name: 'Import 5 transactions' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => {
      expect(await storage.collection('transactions').getAll()).toEqual([]);
    });

    const again = await importAgain(user);
    expect(await again.findAllByDisplayValue('Kavos Namai')).toHaveLength(2);
  });

  it('keeps a rename on rows left unticked to this Review', async () => {
    const { user, dialog } = await review();
    const [first] = dialog.getAllByDisplayValue('Kavos Namai');
    await user.clear(first as HTMLElement);
    await user.type(first as HTMLElement, 'Kavos');
    for (const row of dialog.getAllByRole('checkbox', { name: /^Include Kavos/ })) {
      await user.click(row);
    }
    await user.click(dialog.getByRole('button', { name: 'Import 3 transactions' }));
    await screen.findByText('Imported 3 transactions');

    const again = await importAgain(user);
    expect(await again.findAllByDisplayValue('Kavos Namai')).toHaveLength(2);
  });
});

describe('Import wizard: transfers', () => {
  const savingsIn: Transaction = {
    id: 'savings-in',
    accountId: 'savings',
    date: '2026-11-02',
    amount: 5000,
    payee: 'From current',
    categoryId: 'default:otherIncome',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const others = [account('savings', 'Savings', 'EUR'), account('hryvnia', 'Hryvnia card', 'UAH')];

  async function review(text: string, transactions: Transaction[]) {
    const app = await openWizard(transactions, others);
    await app.user.selectOptions(app.dialog.getByLabelText('Import into'), 'Revolut');
    await app.upload(text);
    await app.user.click(app.dialog.getByRole('button', { name: 'Continue' }));
    await app.dialog.findByText('1 new');
    return app;
  }

  it('links a row to the other side in an account of the same currency, and Undo restores it', async () => {
    const { user, dialog, storage } = await review(revolutTwoPartsCsv, [savingsIn]);
    expect(
      dialog.getByRole('button', {
        name: 'Not a transfer',
        description: 'Transfer to Savings +€50.00',
      }),
    ).toBeInTheDocument();
    expect(dialog.queryByLabelText(/^Payee/)).not.toBeInTheDocument();
    expect(dialog.getByText('1 linked as a transfer')).toBeInTheDocument();

    await user.click(dialog.getByRole('button', { name: 'Import 1 transaction' }));
    await screen.findByText('Imported 1 transaction');
    const saved = await storage.collection('transactions').getAll();
    const imported = saved.find((transaction) => transaction.accountId === 'revolut');
    const other = saved.find((transaction) => transaction.id === 'savings-in');
    expect(imported).toMatchObject({ amount: -5000, payee: '', categoryId: null });
    expect(other).toEqual({
      ...savingsIn,
      payee: '',
      categoryId: null,
      transferId: imported?.transferId,
    });

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => {
      expect(await storage.collection('transactions').getAll()).toEqual([savingsIn]);
    });
  });

  it('imports a plain transaction when the row is marked as not a transfer', async () => {
    const { user, dialog, storage } = await review(revolutTwoPartsCsv, [savingsIn]);
    await user.click(dialog.getByRole('button', { name: 'Not a transfer' }));
    expect(dialog.getByDisplayValue('To EUR Savings')).toBeInTheDocument();
    const link = dialog.getByRole('button', {
      name: 'Link as transfer',
      description: 'Could be a transfer to Savings +€50.00',
    });
    expect(link).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Import 1 transaction' }));
    await screen.findByText('Imported 1 transaction');
    const saved = await storage.collection('transactions').getAll();
    expect(saved.find((transaction) => transaction.id === 'savings-in')).toEqual(savingsIn);
    expect(saved.find((transaction) => transaction.accountId === 'revolut')).toMatchObject({
      payee: 'To EUR Savings',
    });
  });

  it('suggests a transfer between currencies without linking it', async () => {
    const hryvniasIn: Transaction = {
      id: 'uah-in',
      accountId: 'hryvnia',
      date: '2026-11-02',
      amount: 230000,
      payee: 'Top up',
      categoryId: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const { user, dialog, storage } = await review(revolutToHryvniaCsv, [hryvniasIn]);
    await user.click(
      dialog.getByRole('button', {
        name: 'Link as transfer',
        description: 'Could be a transfer to Hryvnia card +₴2,300.00',
      }),
    );
    expect(dialog.getByText('1 linked as a transfer')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Import 1 transaction' }));
    await screen.findByText('Imported 1 transaction');
    const saved = await storage.collection('transactions').getAll();
    const [first, second] = saved;
    expect(first?.transferId).toBeDefined();
    expect(second?.transferId).toBe(first?.transferId);
  });
});
