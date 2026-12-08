import {
  budgetId,
  defaultCategoryId,
  type Budget,
  type Storage,
  type Transaction,
} from '@pillowfund/core';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

// Sample data is relative to today; pin today late in a month so all of it lands in December.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 20, 10, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Home', () => {
  it('invites adding an account when every account is archived', async () => {
    await renderApp('/', {
      seed: (storage) =>
        storage.write({
          save: {
            accounts: [
              {
                id: 'old',
                name: 'Old card',
                type: 'checking',
                currency: 'EUR',
                openingBalance: 0,
                openingDate: '2026-01-01',
                archived: true,
              },
            ],
          },
        }),
    });
    expect(screen.getByRole('heading', { name: 'Start with an account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /import/i })).not.toBeInTheDocument();
  });

  it('opens the import wizard from the first-steps card', async () => {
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
    await user.click(screen.getByRole('button', { name: 'Import CSV' }));
    const wizard = await screen.findByRole('dialog', { name: 'Import transactions' });
    expect(within(wizard).getByLabelText('Choose file')).toBeInTheDocument();
  });

  it('greets and titles the current month', async () => {
    await renderApp('/', { sample: true });
    expect(screen.getByText('Good morning, friend')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'December' })).toBeInTheDocument();
  });

  it('shows overspending kindly', async () => {
    await renderApp('/', { sample: true });
    // Eating out: €3.20 + €74 + €62.80 against €120.
    expect(screen.getByText("€20 over, that's okay")).toBeInTheDocument();
    // Transport: €80 − €6.40 − €39.60.
    expect(screen.getByText('€34 left')).toBeInTheDocument();
  });

  it('says which accounts are left out of the totals', async () => {
    await renderApp('/', { sample: true });
    expect(
      screen.getByText("Monobank isn't counted in budgets yet: it's in another currency."),
    ).toBeInTheDocument();
  });

  it('groups recent transactions by day, each in its account currency', async () => {
    await renderApp('/', { sample: true });
    const recent = screen.getByRole('heading', { name: 'Recent' }).closest('section');
    expect(recent).not.toBeNull();
    const card = within(recent as HTMLElement);
    expect(card.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
    expect(card.getByRole('heading', { name: 'Yesterday' })).toBeInTheDocument();
    expect(card.getByText('+€2,400.00')).toBeInTheDocument();
    expect(card.getByText('−₴1,250.00')).toBeInTheDocument();
  });

  it('lists a quick add first in Recent, ahead of earlier ones that day', async () => {
    const { user } = await renderApp('/', { sample: true });
    vi.setSystemTime(new Date(2026, 11, 20, 10, 5));
    await user.type(screen.getByLabelText('Quick add'), '4 bakery{Enter}');
    const recent = screen.getByRole('heading', { name: 'Recent' }).closest('section');
    const [first] = within(recent as HTMLElement).getAllByRole('listitem');
    expect(first).toHaveTextContent('Bakery');
  });

  it('moves between months', async () => {
    const { user } = await renderApp('/', { sample: true });
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('heading', { level: 1, name: 'November' })).toBeInTheDocument();
    expect(screen.getByText('No transactions this month yet.')).toBeInTheDocument();
    expect(screen.getByText('No budgets for this month yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('heading', { level: 1, name: 'January 2027' })).toBeInTheDocument();
  });

  describe('the month summary', () => {
    const groceries = defaultCategoryId('groceries');
    const eatingOut = defaultCategoryId('eatingOut');
    const spend = (id: string, categoryId: string, amount: number): Transaction => ({
      id,
      accountId: 'card',
      date: '2026-12-10',
      amount,
      payee: 'Shop',
      createdAt: '2026-12-10T09:00:00.000Z',
      categoryId,
    });
    const budget = (categoryId: string, amount: number): Budget => ({
      id: budgetId('2026-12', categoryId),
      month: '2026-12',
      categoryId,
      amount,
    });
    // Spends €250 on groceries and €200 on eating out.
    const seed = (budgets: Budget[]) => async (storage: Storage) => {
      await storage.write({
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
          transactions: [spend('t1', groceries, -25000), spend('t2', eatingOut, -20000)],
          budgets,
        },
      });
    };

    it('shows what was spent when there are no budgets yet, never a negative amount', async () => {
      await renderApp('/', { seed: seed([]) });
      expect(screen.getByRole('heading', { name: 'Spent this month' })).toBeInTheDocument();
      expect(screen.queryByText('Left to spend this month')).not.toBeInTheDocument();
      expect(screen.queryByText('−€450')).not.toBeInTheDocument();
    });

    it('says kindly how far over budget the month is', async () => {
      // €450 spent of €400: eating out is €100 over, the month €50.
      await renderApp('/', { seed: seed([budget(groceries, 30000), budget(eatingOut, 10000)]) });
      expect(screen.getByRole('heading', { name: 'Left to spend this month' })).toBeInTheDocument();
      const over = screen.getByText("€50 over, that's okay");
      expect(over).toHaveClass('text-over-foreground');
      expect(screen.queryByText('−€50')).not.toBeInTheDocument();
    });

    it('shows what is left when under budget', async () => {
      await renderApp('/', { seed: seed([budget(groceries, 30000), budget(eatingOut, 30000)]) });
      expect(screen.getByRole('heading', { name: 'Left to spend this month' })).toBeInTheDocument();
      expect(screen.getByText('€150')).toBeInTheDocument();
    });
  });

  describe('the first time', () => {
    it('invites to add an account, then to bring in history', async () => {
      const { user } = await renderApp('/');
      expect(screen.getByRole('heading', { name: 'Start with an account' })).toBeInTheDocument();
      expect(screen.queryByText('Left to spend this month')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Add account' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Add account' }));
      await user.type(dialog.getByLabelText('Name'), 'Revolut');
      await user.click(dialog.getByRole('button', { name: 'Add account' }));

      expect(screen.getByRole('heading', { name: 'Bring in your history' })).toBeInTheDocument();
      // The button that opened the form now offers the next step.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Import CSV' })).toHaveFocus());
      expect(screen.getByRole('link', { name: 'Set budgets' })).toHaveAttribute('href', '/budgets');
    });
  });
});
