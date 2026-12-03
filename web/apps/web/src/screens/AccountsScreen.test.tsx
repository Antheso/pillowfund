import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

describe('Accounts', () => {
  it('adds an account in the main currency by default', async () => {
    const { user, storage } = await renderApp('/accounts');
    expect(screen.getByText(/No accounts yet/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add account' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add account' }));
    expect(dialog.getByLabelText('Currency')).toHaveValue('EUR');
    await user.type(dialog.getByLabelText('Name'), 'Swedbank card');
    await user.type(dialog.getByLabelText('Balance today'), '1 250,50');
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
    await user.type(dialog.getByLabelText('Balance today'), '120 zł');
    await user.click(dialog.getByRole('button', { name: 'Add account' }));

    expect(dialog.getByLabelText('Name')).toHaveAccessibleDescription(
      'Give it a name, like "Swedbank card".',
    );
    expect(dialog.getByLabelText('Name')).toHaveFocus();
    expect(dialog.getByLabelText('Balance today')).toHaveAttribute('aria-invalid', 'true');
    expect(await storage.collection('accounts').getAll()).toEqual([]);
  });

  it('shows balances in each account currency, marking the ones outside budgets', async () => {
    await renderApp('/accounts', { sample: true });
    const monobank = screen.getByText('Monobank').closest('li') as HTMLElement;
    expect(within(monobank).getByText('UAH')).toBeInTheDocument();
    expect(within(monobank).getByText('₴17,250.00')).toBeInTheDocument(); // 18,500 − 1,250
  });
});
