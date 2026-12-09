import type { Storage } from '@pillowfund/core';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';

// A module whose factory throws makes its `import()` reject, as a failed download does.
vi.mock('@/screens/AccountsScreen', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
vi.mock('@/screens/import/ImportWizard', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});
// Downloads fine, then breaks while rendering: a bug, not a connection problem.
vi.mock('@/screens/SettingsScreen', () => ({
  SettingsScreen: () => {
    throw new Error('A bug in Settings');
  },
}));

const reload = vi.fn();
const realLocation = window.location;
beforeEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...realLocation, reload },
  });
});
afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
  reload.mockReset();
  vi.restoreAllMocks();
});

const withAccount = (storage: Storage) =>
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
  });

describe('a screen whose code fails to download', () => {
  it('says so inside the layout, and the sidebar still works', async () => {
    const { user } = await renderApp('/accounts');
    expect(screen.getByRole('heading', { name: "This part didn't load" })).toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: 'Budgets' })[0] as HTMLElement);
    expect(await screen.findByRole('heading', { name: 'Budgets' })).toBeInTheDocument();
  });

  it('reloads the page once per "Try again"', async () => {
    const { user } = await renderApp('/accounts');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalledTimes(1);
    // The message stays: if the fresh page fails too, it shows again rather than reloading.
    expect(screen.getByRole('heading', { name: "This part didn't load" })).toBeInTheDocument();
  });

  it("doesn't reload while offline, where a reload would lose the app", async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { user } = await renderApp('/accounts');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: "This part didn't load" })).toBeInTheDocument();
  });
});

describe('the import wizard failing to download', () => {
  it('says so in a dialog and leaves Home standing', async () => {
    const { user } = await renderApp('/', { seed: withAccount });
    await user.click(screen.getByRole('button', { name: /import/i }));

    const dialog = await screen.findByRole('dialog', { name: "This part didn't load" });
    expect(within(dialog).getByRole('button', { name: 'Try again' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /import/i })).toBeInTheDocument();
  });
});

describe('a screen with a real bug', () => {
  it("isn't passed off as a connection problem", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderApp('/settings');
    expect(await screen.findByText('A bug in Settings')).toBeInTheDocument();
    expect(screen.queryByText("This part didn't load")).not.toBeInTheDocument();
  });
});
