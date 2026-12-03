import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';

describe('Settings', () => {
  it('pins a theme and goes back to following the device', async () => {
    const { user } = await renderApp('/settings');
    expect(screen.getByRole('radio', { name: 'Same as this device' })).toBeChecked();

    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('pillowfund.theme')).toBe('dark');

    await user.click(screen.getByRole('radio', { name: 'Same as this device' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('pillowfund.theme')).toBeNull();
  });

  it('switches the language everywhere', async () => {
    const { user } = await renderApp('/settings');
    await user.click(screen.getByRole('radio', { name: 'Українська' }));
    expect(document.documentElement.lang).toBe('uk');
    expect(localStorage.getItem('pillowfund.language')).toBe('uk');
    expect(screen.getByRole('heading', { level: 1, name: 'Налаштування' })).toBeInTheDocument();
    // Sidebar and bottom tabs (jsdom shows both, without our CSS).
    expect(screen.getAllByRole('navigation', { name: 'Головне меню' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Головна' })).toHaveLength(2);
  });

  it('loads sample data in development builds', async () => {
    const { user } = await renderApp('/settings');
    await user.click(screen.getByRole('button', { name: 'Load sample data' }));
    await user.click(screen.getAllByRole('link', { name: 'Home' })[0] as HTMLElement);
    expect(await screen.findByText('Left to spend this month')).toBeInTheDocument();
  });
});
