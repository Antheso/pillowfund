import { defineProject, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Reuses the app's Vite config, so tests run the same compiled code (React Compiler
// included) and the same `@` alias.
export default mergeConfig(
  viteConfig,
  defineProject({
    test: {
      name: 'web',
      // e2e/ holds Playwright's tests, which run against the built app (`just e2e`).
      include: ['src/**/*.test.{ts,tsx}'],
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }),
);
