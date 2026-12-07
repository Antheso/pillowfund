import { test as base, expect } from '@playwright/test';

/** "Now" in every test, so screens and their dates don't depend on when the suite runs. */
const now = new Date('2026-11-18T12:00:00+02:00');

/**
 * Playwright's `test`, with the clock fixed at `now` and a fresh browser profile (so an empty
 * vault) per test. A console error, an uncaught exception or a Content Security Policy
 * violation fails the test.
 */
export const test = base.extend<{ problems: string[] }>({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(now);
    await use(page);
  },
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use(problems);
      expect(problems, 'console errors, exceptions and CSP violations').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
