import { defineConfig } from '@playwright/test';

// End-to-end tests: the built app in a real browser, served by `vite preview` with the
// production Content Security Policy. Build first; `just e2e` does both.
const port = 4174; // Not preview's 4173, so a `just preview` left running can't be tested by mistake.

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    browserName: 'chromium',
    // English with euros, in a fixed time zone, wherever the suite runs.
    locale: 'en-IE',
    timezoneId: 'Europe/Vilnius',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm exec vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
  },
});
