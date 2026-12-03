import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

describe('App layout', () => {
  it('reaches every screen from the sidebar', async () => {
    const { user } = await renderApp('/');
    // jsdom doesn't apply our CSS, so the hidden bottom tabs are there too; the sidebar comes first.
    const [sidebarNav] = screen.getAllByRole('navigation', { name: 'Main' });
    const sidebar = within(sidebarNav as HTMLElement);
    for (const name of [
      'Transactions',
      'Budgets',
      'Categories',
      'Accounts',
      'Insights',
      'Settings',
    ]) {
      await user.click(sidebar.getByRole('link', { name }));
      expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
    }
  });

  it('opens the rest of the screens from More on phones', async () => {
    const { user } = await renderApp('/');
    await user.click(screen.getByRole('button', { name: 'More' }));
    const sheet = within(screen.getByRole('dialog', { name: 'More' }));
    await user.click(sheet.getByRole('link', { name: 'Insights' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument();
  });

  it('sends unknown addresses home', async () => {
    await renderApp('/nowhere');
    expect(screen.getByText(/^Good (morning|afternoon|evening), friend$/)).toBeInTheDocument();
  });
});
