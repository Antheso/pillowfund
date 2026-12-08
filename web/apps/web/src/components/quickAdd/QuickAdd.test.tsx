import { defaultCategoryId, toIsoDate } from '@pillowfund/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

// jsdom's user agent isn't Apple's, so the shortcut is Ctrl+K here.
const pressShortcut = () => fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });

describe('Quick add', () => {
  it('takes the last one back with Undo', async () => {
    const { user, storage } = await renderApp('/', { sample: true });
    const field = screen.getByLabelText('Quick add');
    await user.type(field, '4 bakery{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('Added −€4.00, Bakery');
    const payees = async () =>
      (await storage.collection('transactions').getAll()).map((transaction) => transaction.payee);
    expect(await payees()).toContain('Bakery');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Removed −€4.00, Bakery');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    expect(field).toHaveFocus();
    await waitFor(async () => expect(await payees()).not.toContain('Bakery'));
  });

  it('adds "12.50 coffee" to the first account, with a guessed category, dated today', async () => {
    const { user, storage } = await renderApp('/', { sample: true });
    const field = screen.getByLabelText('Quick add');

    await user.type(field, '12.50 coffee');
    expect(screen.getByText('−€12.50')).toBeInTheDocument();
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Eating out');
    await user.keyboard('{Enter}');

    expect(field).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent('Added −€12.50, Coffee');
    const saved = (await storage.collection('transactions').getAll()).find(
      (transaction) => transaction.payee === 'Coffee',
    );
    expect(saved).toMatchObject({
      accountId: 'sample-swedbank',
      amount: -1250,
      categoryId: defaultCategoryId('eatingOut'),
      date: toIsoDate(new Date()),
    });
    expect(
      within(
        screen.getByRole('heading', { name: 'Recent' }).closest('section') as HTMLElement,
      ).getByText('Coffee'),
    ).toBeVisible();
  });

  it('files a known chain under its category with no history', async () => {
    const { user } = await renderApp('/', {
      seed: (storage) =>
        storage.write({
          save: {
            accounts: [
              {
                id: 'card',
                name: 'Card',
                type: 'checking',
                currency: 'EUR',
                openingBalance: 0,
                openingDate: '2026-01-01',
                archived: false,
              },
            ],
          },
        }),
    });
    await user.type(screen.getByLabelText('Quick add'), '5 bolt');
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Transport');
  });

  it('keeps a category and account picked by hand, and remembers the account', async () => {
    const { user, storage } = await renderApp('/', { sample: true });
    await user.type(screen.getByLabelText('Quick add'), 'Gift for mum 30');
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Gifts');

    await user.selectOptions(screen.getByLabelText('Category'), 'Fun');
    await user.selectOptions(screen.getByLabelText('Account'), 'Revolut');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    const saved = (await storage.collection('transactions').getAll()).find(
      (transaction) => transaction.payee === 'Gift for mum',
    );
    expect(saved).toMatchObject({
      accountId: 'sample-revolut',
      amount: -3000,
      categoryId: defaultCategoryId('fun'),
    });

    await user.type(screen.getByLabelText('Quick add'), '5 bus');
    expect(screen.getByLabelText('Account')).toHaveDisplayValue('Revolut');
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Transport');
  });

  it('treats a leading + as income and offers only income categories', async () => {
    const { user } = await renderApp('/', { sample: true });
    await user.type(screen.getByLabelText('Quick add'), '+2400 salary');
    const form = within(screen.getByLabelText('Quick add').closest('form') as HTMLElement);
    expect(form.getByText('+€2,400.00')).toBeInTheDocument();
    const category = screen.getByLabelText('Category');
    expect(category).toHaveDisplayValue('Salary');
    expect(within(category).queryByRole('option', { name: 'Groceries' })).not.toBeInTheDocument();
  });

  it('explains what is missing instead of saving', async () => {
    const { user, storage } = await renderApp('/', { sample: true });
    const before = (await storage.collection('transactions').getAll()).length;
    const field = screen.getByLabelText('Quick add');

    await user.type(field, 'coffee{Enter}');
    expect(field).toHaveAccessibleDescription('Start with an amount, like 12.50 coffee.');
    expect(field).toHaveAttribute('aria-invalid', 'true');

    await user.clear(field);
    await user.type(field, '12.50{Enter}');
    expect(field).toHaveAccessibleDescription('Add what it was for, like 12.50 coffee.');
    expect(await storage.collection('transactions').getAll()).toHaveLength(before);
  });

  it('explains itself when Add is pressed with an empty field', async () => {
    const { user } = await renderApp('/', { sample: true });
    const field = screen.getByLabelText('Quick add');
    expect(field).not.toHaveAccessibleDescription();

    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription('Start with an amount, like 12.50 coffee.');
    expect(field).toHaveAttribute('aria-invalid', 'true');

    await user.type(field, '1');
    expect(field).not.toHaveAttribute('aria-invalid');
  });

  it('focuses the Home field with Ctrl+K', async () => {
    await renderApp('/', { sample: true });
    pressShortcut();
    expect(screen.getByLabelText('Quick add')).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a dialog with Ctrl+K on other screens, also with a Ukrainian keyboard layout', async () => {
    const { user, storage } = await renderApp('/accounts', { sample: true });
    fireEvent.keyDown(window, { key: 'л', code: 'KeyK', ctrlKey: true });

    const dialog = within(screen.getByRole('dialog', { name: 'Quick add' }));
    expect(dialog.getByLabelText('Quick add')).toHaveFocus();
    await user.keyboard('7 taxi{Enter}');
    expect(dialog.getByRole('status')).toHaveTextContent('Added −€7.00, Taxi');
    const saved = (await storage.collection('transactions').getAll()).find(
      (transaction) => transaction.payee === 'Taxi',
    );
    expect(saved?.categoryId).toBe(defaultCategoryId('transport'));

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives focus back to where Ctrl+K was pressed when the dialog closes', async () => {
    const { user } = await renderApp('/accounts', { sample: true });
    const opener = screen.getByRole('button', { name: 'Add account' });
    opener.focus();
    fireEvent.keyDown(opener, { key: 'k', code: 'KeyK', ctrlKey: true });
    expect(
      within(screen.getByRole('dialog', { name: 'Quick add' })).getByLabelText('Quick add'),
    ).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('ignores the shortcut with other modifiers', async () => {
    await renderApp('/accounts', { sample: true });
    fireEvent.keyDown(window, { key: 'k', code: 'KeyK', metaKey: true });
    fireEvent.keyDown(window, { key: 'K', code: 'KeyK', ctrlKey: true, shiftKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks for an account first when there is none', async () => {
    const { user, router } = await renderApp('/');
    expect(screen.queryByLabelText('Quick add')).not.toBeInTheDocument();

    pressShortcut();
    const dialog = within(screen.getByRole('dialog', { name: 'Quick add' }));
    expect(dialog.getByText('Quick add needs an account to put things in.')).toBeVisible();
    await user.click(dialog.getByRole('link', { name: 'Add account' }));

    expect(router.state.location.pathname).toBe('/accounts');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
