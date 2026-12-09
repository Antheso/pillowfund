/**
 * Code that isn't in the first download: the screens and dialogs Vite splits into their own
 * bundles (at each dynamic `import()`). Each `import()` is written here once and shared by the
 * route or component that opens it and by `preloadLazyModules`.
 */

/**
 * A bundle didn't download: the device is offline, or a deploy removed the old files while
 * the tab was open. Kept apart from other errors so a real bug never reads as "check your
 * connection".
 */
export class DownloadFailedError extends Error {
  constructor(cause: unknown) {
    super('A bundle failed to download', { cause });
    this.name = 'DownloadFailedError';
  }
}

function lazyModule<T>(load: () => Promise<T>): () => Promise<T> {
  return () =>
    load().catch((cause: unknown) => {
      throw new DownloadFailedError(cause);
    });
}

export const loadTransactionsScreen = lazyModule(() =>
  import('@/screens/transactions/TransactionsScreen').then((m) => m.TransactionsScreen),
);
export const loadAccountsScreen = lazyModule(() =>
  import('@/screens/AccountsScreen').then((m) => m.AccountsScreen),
);
export const loadSettingsScreen = lazyModule(() =>
  import('@/screens/SettingsScreen').then((m) => m.SettingsScreen),
);
export const loadImportWizard = lazyModule(() =>
  import('@/screens/import/ImportWizard').then((m) => m.ImportWizard),
);

/**
 * Downloads every lazy bundle in the background, so a screen opened later (even after the
 * device goes offline) already has its code. The browser fetches each module once, so the
 * routes reuse these downloads. A failure here stays quiet: opening that screen tries again
 * and says so if it still can't.
 */
export function preloadLazyModules(): void {
  for (const load of [
    loadTransactionsScreen,
    loadAccountsScreen,
    loadSettingsScreen,
    loadImportWizard,
  ]) {
    load().catch(() => undefined);
  }
}

/**
 * Runs `task` once the browser is idle. Safari has no `requestIdleCallback`, so there it
 * waits a moment instead. Returns a cancel function.
 */
export function whenIdle(task: () => void): () => void {
  if (typeof requestIdleCallback === 'function') {
    // The timeout makes sure a page that's never idle still gets it.
    const handle = requestIdleCallback(task, { timeout: 5000 });
    return () => cancelIdleCallback(handle);
  }
  const handle = setTimeout(task, 1000);
  return () => clearTimeout(handle);
}
