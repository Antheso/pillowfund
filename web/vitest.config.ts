import { defineConfig } from 'vitest/config';

// One Vitest run across the workspace; each package keeps its own config.
export default defineConfig({
  test: {
    projects: ['apps/*/vitest.config.ts', 'packages/*/vitest.config.ts'],
  },
});
