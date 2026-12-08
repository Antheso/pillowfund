import type { Account, Transaction } from '@pillowfund/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

describe('Accounts', () => {
  it('adds an account in the main currency by default', async () => {
    const { user, storage } = await renderApp('/accounts');
    expect(screen.getByText(/No accounts yet/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add account' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add account' }));
    expect(dialog.getByLabelText('Currency')).toHaveValue('EUR');
    expect(dialog.getByLabelText('Balance right now')).toHaveAccessibleDescription(
      "What your bank shows now, after today's spending. Only transactions from tomorrow on change it. You can change this later.",
    );
    await user.type(dialog.getByLabelText('Name'), 'Swedbank card');
    await user.type(dialog.getByLabelText('Balance right now'), '1 250,50');
    await user.click(dialog.getByRole('button', { name: 'Add account' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Swedbank card')).toBeInTheDocument();
    expect(screen.getByText('€1,250.50')).toBeInTheDocument();
    const [stored] = await storage.collection('accounts').getAll();
    expect(stored).toMatchObject({
      name: 'Swedbank card',
      currency: 'EUR',
      openingBalance: 125050,
    });
  });

  it('explains what to fix, kindly, and keeps the dialog open', async () => {
    const { user, storage } = await renderApp('/accounts');
    await user.click(screen.getByRole('button', { name: 'Add account' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add account' }));
    await user.type(dialog.getByLabelText('Balance right now'), '120 zł');
    await user.click(dialog.getByRole('button', { name: 'Add account' }));

    expect(dialog.getByLabelText('Name')).toHaveAccessibleDescription(
      'Give it a name, like "Swedbank card".',
    );
    expect(dialog.getByLabelText('Name')).toHaveFocus();
    expect(dialog.getByLabelText('Balance right now')).toHaveAttribute('aria-invalid', 'true');
    expect(await storage.collection('accounts').getAll()).toEqual([]);
  });

  it('shows balances in each account currency, marking the ones outside budgets', async () => {
    await renderApp('/accounts', { sample: true });
    const monobank = screen.getByText('Monobank').closest('li') as HTMLElement;
    expect(within(monobank).getByText('UAH')).toBeInTheDocument();
    expect(within(monobank).getByText('₴17,250.00')).toBeInTheDocument(); // 18,500 − 1,250
  });
});

describe('Accounts: edit, archive, delete', () => {
  const account = (id: string, name: string): Account => ({
    id,
    name,
    type: 'checking',
    currency: 'EUR',
    openingBalance: 10_000,
    openingDate: '2026-11-01',
    archived: false,
  });
  const tx = (id: string, accountId: string, changes: Partial<Transaction> = {}): Transaction => ({
    id,
    accountId,
    date: '2026-11-02',
    amount: -500,
    payee: 'Shop',
    categoryId: 'default:groceries',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...changes,
  });
  const accounts = [account('card', 'Card'), account('savings', 'Savings')];
  const transactions = [
    tx('coffee', 'card'),
    tx('out', 'card', { payee: '', categoryId: null, transferId: 't1' }),
    tx('in', 'savings', { amount: 500, payee: '', categoryId: null, transferId: 't1' }),
  ];

  async function render(seedAccounts = accounts) {
    return renderApp('/accounts', {
      seed: async (storage) => {
        await storage.write({ save: { accounts: seedAccounts, transactions } });
      },
    });
  }

  it('renames an account and changes its starting balance and date', async () => {
    const { user, storage } = await render();
    await user.click(screen.getByRole('button', { name: 'Edit Card' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Edit account' }));
    expect(dialog.getByLabelText('Currency')).toBeDisabled();
    expect(dialog.getByLabelText('Currency')).toHaveAccessibleDescription(
      'Fixed once the account has transactions.',
    );
    expect(dialog.getByLabelText('Starting balance')).toHaveAccessibleDescription(
      'What your bank showed at the end of the starting date.',
    );
    expect(dialog.getByLabelText('Starting date')).toHaveAccessibleDescription(
      'Transactions on or before it are already in the starting balance.',
    );
    await user.clear(dialog.getByLabelText('Name'));
    await user.type(dialog.getByLabelText('Name'), 'Everyday card');
    await user.clear(dialog.getByLabelText('Starting balance'));
    await user.type(dialog.getByLabelText('Starting balance'), '200');
    await user.clear(dialog.getByLabelText('Starting date'));
    await user.type(dialog.getByLabelText('Starting date'), '2026-11-03');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await storage.collection('accounts').get('card')).toEqual({
      ...accounts[0],
      name: 'Everyday card',
      openingBalance: 20_000,
      openingDate: '2026-11-03',
    });
    const row = screen.getByText('Everyday card').closest('li') as HTMLElement;
    expect(within(row).getByText('€200.00')).toBeInTheDocument();
  });

  it('archives an account into its own list at once, and Undo brings it back', async () => {
    const { user, storage } = await render();
    expect(screen.queryByRole('button', { name: 'Delete Card' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Archive Card' }));
    await screen.findByText('Card archived');
    const archived = screen.getByRole('region', { name: 'Archived' });
    expect(within(archived).getByText('Card')).toBeInTheDocument();
    expect((await storage.collection('accounts').get('card'))?.archived).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Archived' })).toBeNull());
  });

  it('unarchives an account', async () => {
    const { user, storage } = await render([{ ...account('card', 'Card'), archived: true }]);
    await user.click(screen.getByRole('button', { name: 'Unarchive Card' }));
    await screen.findByText('Card is back in your accounts');
    expect((await storage.collection('accounts').get('card'))?.archived).toBe(false);
  });

  it('deletes an archived account with its transactions, keeping the other side of a transfer', async () => {
    const card = { ...account('card', 'Card'), archived: true };
    const { user, storage } = await render([card, account('savings', 'Savings')]);
    await user.click(screen.getByRole('button', { name: 'Delete Card' }));
    const dialog = within(
      screen.getByRole('alertdialog', { name: 'Delete Card and its 2 transactions?' }),
    );
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      'Transfers with other accounts stay there as plain transactions.',
    );
    expect(dialog.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    await screen.findByText('Card deleted');
    expect(await storage.collection('accounts').getAll()).toEqual([accounts[1]]);
    expect(await storage.collection('transactions').getAll()).toEqual([
      {
        id: 'in',
        accountId: 'savings',
        date: '2026-11-02',
        amount: 500,
        payee: 'Card',
        categoryId: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => {
      expect(await storage.collection('transactions').getAll()).toHaveLength(3);
    });
    expect(await storage.collection('accounts').getAll()).toHaveLength(2);
    expect(await storage.collection('transactions').get('in')).toEqual(transactions[2]);
  });

  it('asks a shorter question for an account with no transactions, and Keep it keeps it', async () => {
    const { user, storage } = await render([{ ...account('cash', 'Cash'), archived: true }]);
    await user.click(screen.getByRole('button', { name: 'Delete Cash' }));
    const dialog = within(screen.getByRole('alertdialog', { name: 'Delete Cash?' }));
    expect(dialog.getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await user.click(dialog.getByRole('button', { name: 'Keep it' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Cash' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await storage.collection('accounts').getAll()).toHaveLength(1);
  });

  it('keeps focus on an account as it moves between the lists', async () => {
    const { user } = await render();
    await user.click(screen.getByRole('button', { name: 'Archive Card' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Unarchive Card' })).toHaveFocus(),
    );
    await user.click(screen.getByRole('button', { name: 'Unarchive Card' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit Card' })).toHaveFocus());
  });

  it('moves focus to the next archived account after a delete, then to the heading', async () => {
    const { user } = await render([
      { ...account('card', 'Card'), archived: true },
      { ...account('savings', 'Savings'), archived: true },
    ]);
    await user.click(screen.getByRole('button', { name: 'Delete Card' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Unarchive Savings' })).toHaveFocus(),
    );

    await user.click(screen.getByRole('button', { name: 'Delete Savings' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Accounts' })).toHaveFocus(),
    );
  });

  it('returns focus to Delete when Keep it closes the question', async () => {
    const { user } = await render([{ ...account('cash', 'Cash'), archived: true }]);
    await user.click(screen.getByRole('button', { name: 'Delete Cash' }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete Cash' })).toHaveFocus());
  });

  it('lets the currency change while an account has no transactions', async () => {
    const { user } = await render([account('cash', 'Cash')]);
    await user.click(screen.getByRole('button', { name: 'Edit Cash' }));
    expect(
      within(screen.getByRole('dialog', { name: 'Edit account' })).getByLabelText('Currency'),
    ).toBeEnabled();
  });
});

describe('Form dialogs on phones', () => {
  beforeEach(() => {
    const desktop = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...desktop(query),
      matches: false,
    }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('fill the screen from the bottom: Add account and quick add', async () => {
    const { user } = await renderApp('/accounts');
    await user.click(screen.getByRole('button', { name: 'Add account' }));
    expect(screen.getByRole('dialog', { name: 'Add account' })).toHaveAttribute(
      'data-side',
      'bottom',
    );
    await user.keyboard('{Escape}');

    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });
    expect(await screen.findByRole('dialog', { name: 'Quick add' })).toHaveAttribute(
      'data-side',
      'bottom',
    );
  });
});
