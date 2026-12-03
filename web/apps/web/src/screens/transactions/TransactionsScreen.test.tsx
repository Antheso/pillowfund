import { defaultCategoryId, type Account, type Storage, type Transaction } from '@pillowfund/core';
import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

const minus = '−';

const account = (id: string, name: string, currency: Account['currency']): Account => ({
  id,
  name,
  type: 'checking',
  currency,
  openingBalance: 0,
  openingDate: '2026-01-01',
  archived: false,
});

// Invented records; "today" is pinned to 18 November 2026 below.
const transactions: Transaction[] = [
  {
    id: 't-rimi',
    accountId: 'card',
    date: '2026-11-18',
    amount: -1250,
    payee: 'Rimi',
    categoryId: defaultCategoryId('groceries'),
  },
  {
    id: 't-pay',
    accountId: 'card',
    date: '2026-11-17',
    amount: 240000,
    payee: 'Acme payroll',
    categoryId: defaultCategoryId('salary'),
  },
  {
    id: 't-silpo',
    accountId: 'hryvnia',
    date: '2026-11-10',
    amount: -32000,
    payee: 'Silpo',
    categoryId: defaultCategoryId('groceries'),
  },
  {
    id: 't-cinema',
    accountId: 'card',
    date: '2026-11-05',
    amount: -900,
    payee: 'Cinema',
    categoryId: null,
    note: 'with friends',
  },
  {
    id: 't-october',
    accountId: 'card',
    date: '2026-10-30',
    amount: -500,
    payee: 'Rimi',
    categoryId: defaultCategoryId('groceries'),
  },
];

async function seed(storage: Storage) {
  await storage
    .collection('accounts')
    .putMany([account('card', 'Card', 'EUR'), account('hryvnia', 'Hryvnia card', 'UAH')]);
  await storage.collection('transactions').putMany(transactions);
}

const open = (path = '/transactions') => renderApp(path, { seed });

/** Payees of the rows shown, top to bottom. */
const payees = () =>
  screen
    .queryAllByRole('listitem')
    .map((row) => row.querySelector('.font-semibold')?.textContent ?? '');

const headings = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

beforeEach(() => {
  // Only the clock is faked; timers stay real so user events and animations run.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 18, 12));
});
afterEach(() => vi.useRealTimers());

describe('Transactions', () => {
  it("lists this month's transactions by day, newest first", async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Transactions' })).toBeInTheDocument();
    expect(payees()).toEqual(['Rimi', 'Acme payroll', 'Silpo', 'Cinema']);
    expect(headings()).toEqual([
      'Today · 1 transaction',
      'Yesterday · 1 transaction',
      expect.stringContaining('10'),
      expect.stringContaining('5'),
    ]);
    expect(screen.getByText(/with friends/)).toBeInTheDocument();
  });

  it('sums in, out and net per currency, never mixing them', async () => {
    await open();
    const summary = screen.getByText('For the 4 transactions shown').parentElement as HTMLElement;
    expect(within(summary).getByText('+€2,400.00')).toBeInTheDocument();
    expect(within(summary).getByText('€21.50')).toBeInTheDocument();
    expect(within(summary).getByText('+€2,378.50')).toBeInTheDocument();
    expect(within(summary).getByText('₴320.00')).toBeInTheDocument();
    expect(within(summary).getByText(`${minus}₴320.00`)).toBeInTheDocument();
  });

  it('keeps filters in the URL, and Back undoes a search in one step', async () => {
    const { user, router } = await open();

    await user.type(screen.getByLabelText('Search'), 'rimi');
    expect(router.state.location.search).toBe('?q=rimi');
    expect(payees()).toEqual(['Rimi']);

    await act(() => router.navigate(-1));
    expect(screen.getByLabelText('Search')).toHaveValue('');
    expect(payees()).toHaveLength(4);

    await user.selectOptions(screen.getByLabelText('Account'), 'Hryvnia card');
    expect(router.state.location.search).toBe('?account=hryvnia');
    expect(payees()).toEqual(['Silpo']);
  });

  it('opens filtered from a link, and clears filters that match nothing', async () => {
    const { user, router } = await open('/transactions?month=2026-10&account=hryvnia&q=rimi');
    expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(router.state.location.search).toBe('');
    expect(payees()).toHaveLength(4);
  });

  it('filters to transactions without a category', async () => {
    const { user } = await open();
    await user.selectOptions(screen.getByLabelText('Category'), 'No category');
    expect(payees()).toEqual(['Cinema']);
  });

  it('groups by category, with no category last', async () => {
    const { user, router } = await open();
    await user.click(screen.getByRole('button', { name: 'Category' }));

    expect(router.state.location.search).toBe('?group=category');
    expect(screen.getByRole('button', { name: 'Category' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(headings()).toEqual([
      'Groceries · 2 transactions',
      'Salary · 1 transaction',
      'No category · 1 transaction',
    ]);
    expect(screen.getByText(`${minus}€12.50 · ${minus}₴320.00`)).toBeInTheDocument();
  });

  it('steps to the previous month', async () => {
    const { user, router } = await open();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(router.state.location.search).toBe('?month=2026-10');
    expect(payees()).toEqual(['Rimi']);
  });
});

describe('Transactions on phones', () => {
  beforeEach(() => {
    const desktop = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...desktop(query),
      matches: false,
    }));
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps account, category and group by in a Filters sheet', async () => {
    const { user, router } = await open();
    expect(screen.queryByLabelText('Account')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add transaction' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    const sheet = await screen.findByRole('dialog', { name: 'Filters' });
    await user.selectOptions(within(sheet).getByLabelText('Account'), 'Hryvnia card');
    await user.click(within(sheet).getByRole('button', { name: 'Category' }));
    await user.click(within(sheet).getByRole('button', { name: 'Done' }));

    expect(router.state.location.search).toBe('?account=hryvnia&group=category');
    expect(screen.getByRole('button', { name: 'Filters, 1 on' })).toBeInTheDocument();
    expect(payees()).toEqual(['Silpo']);
  });
});

describe('Transaction editor', () => {
  it('adds a transaction', async () => {
    const { user, storage } = await open();
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const editor = await screen.findByRole('dialog', { name: 'Add transaction' });

    // A new transaction starts with the amount.
    expect(within(editor).getByLabelText(/^Amount/)).toHaveFocus();
    await user.selectOptions(within(editor).getByLabelText('Account'), 'Card');
    await user.type(within(editor).getByLabelText('Amount (EUR)'), '7.40');
    await user.type(within(editor).getByLabelText('Payee'), 'Bakery');
    await user.selectOptions(within(editor).getByLabelText('Category'), 'Eating out');
    await user.type(within(editor).getByLabelText('Note'), 'croissants');
    await user.click(within(editor).getByRole('button', { name: 'Add transaction' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const saved = (await storage.collection('transactions').getAll()).find(
      (transaction) => transaction.payee === 'Bakery',
    );
    expect(saved).toMatchObject({
      accountId: 'card',
      date: '2026-11-18',
      amount: -740,
      categoryId: defaultCategoryId('eatingOut'),
      note: 'croissants',
    });
    expect(payees()).toContain('Bakery');
  });

  it('points to the first field to fix', async () => {
    const { user } = await open();
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    const editor = await screen.findByRole('dialog', { name: 'Add transaction' });
    const submit = within(editor).getByRole('button', { name: 'Add transaction' });

    await user.click(submit);
    expect(within(editor).getByText('Add an amount, like 12.50.')).toBeInTheDocument();
    expect(within(editor).getByLabelText(/^Amount/)).toHaveFocus();

    await user.type(within(editor).getByLabelText(/^Amount/), '3');
    await user.click(submit);
    expect(within(editor).getByLabelText('Payee')).toHaveFocus();
    expect(within(editor).getByLabelText('Payee')).toHaveAccessibleDescription(
      'Add who it was paid to or from, like "Rimi".',
    );
  });

  it('edits a transaction in place, keeping its id', async () => {
    const { user, storage } = await open();
    await user.click(screen.getByRole('button', { name: /^Rimi/ }));
    const editor = await screen.findByRole('dialog', { name: 'Edit transaction' });

    const amount = within(editor).getByLabelText('Amount (EUR)');
    expect(amount).toHaveValue('12.50');
    await user.clear(amount);
    await user.type(amount, '13');
    await user.click(within(editor).getByRole('radio', { name: 'Money in' }));
    await user.click(within(editor).getByRole('button', { name: 'Save' }));

    // Money in offers income categories only, so Groceries no longer fits.
    expect(await storage.collection('transactions').get('t-rimi')).toMatchObject({
      amount: 1300,
      payee: 'Rimi',
      categoryId: null,
    });
    expect(screen.getByRole('button', { name: /^Rimi/ })).toHaveTextContent('+€13.00');
  });

  it('asks before deleting, and keeps the transaction on "Keep it"', async () => {
    const { user, storage } = await open();
    await user.click(screen.getByRole('button', { name: /^Cinema/ }));
    const editor = await screen.findByRole('dialog', { name: 'Edit transaction' });

    await user.click(within(editor).getByRole('button', { name: 'Delete' }));
    expect(within(editor).getByRole('button', { name: 'Keep it' })).toHaveFocus();
    await user.click(within(editor).getByRole('button', { name: 'Keep it' }));
    expect(await storage.collection('transactions').get('t-cinema')).toBeDefined();

    await user.click(within(editor).getByRole('button', { name: 'Delete' }));
    const question = within(editor).getByRole('group', {
      name: "Delete this transaction? This can't be undone.",
    });
    await user.click(within(question).getByRole('button', { name: 'Delete' }));

    expect(await storage.collection('transactions').get('t-cinema')).toBeUndefined();
    expect(payees()).not.toContain('Cinema');
  });
});
