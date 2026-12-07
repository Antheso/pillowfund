import { screen, within } from '@testing-library/react';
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
        storage.collection('accounts').put({
          id: 'old',
          name: 'Old card',
          type: 'checking',
          currency: 'EUR',
          openingBalance: 0,
          openingDate: '2026-01-01',
          archived: true,
        }),
    });
    expect(screen.getByRole('heading', { name: 'Start with an account' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /import/i })).not.toBeInTheDocument();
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
      expect(screen.getByRole('link', { name: 'Set budgets' })).toHaveAttribute('href', '/budgets');
    });
  });
});
