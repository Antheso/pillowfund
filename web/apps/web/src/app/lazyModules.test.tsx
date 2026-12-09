import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';
import { whenIdle } from './lazyModules';

// Each lazy module notes when it's imported (its factory runs on the first `import()`).
const imported = vi.hoisted(() => new Set<string>());
vi.mock('@/screens/transactions/TransactionsScreen', async (original) => {
  imported.add('transactions');
  return original();
});
vi.mock('@/screens/AccountsScreen', async (original) => {
  imported.add('accounts');
  return original();
});
vi.mock('@/screens/SettingsScreen', async (original) => {
  imported.add('settings');
  return original();
});
vi.mock('@/screens/import/ImportWizard', async (original) => {
  imported.add('importWizard');
  return original();
});

afterEach(() => {
  // Unmount first: the layout cancels its idle callback with the stubbed globals.
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('preloading', () => {
  it('downloads the lazy screens and the import wizard once Home is up and the browser is idle', async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal('requestIdleCallback', (task: () => void) => idle.push(task));
    vi.stubGlobal('cancelIdleCallback', () => undefined);

    await renderApp('/');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(imported).toEqual(new Set());

    for (const task of idle) task();
    await waitFor(() =>
      expect(imported).toEqual(new Set(['transactions', 'accounts', 'settings', 'importWizard'])),
    );
  });
});

describe('whenIdle', () => {
  it('waits a moment where the browser has no requestIdleCallback', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const task = vi.fn();
    whenIdle(task);
    expect(task).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(task).toHaveBeenCalledOnce();
  });

  it('can be cancelled', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    vi.useFakeTimers();
    const task = vi.fn();
    whenIdle(task)();
    vi.advanceTimersByTime(1000);
    expect(task).not.toHaveBeenCalled();
  });
});
