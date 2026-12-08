// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const browserApis = [
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'navigator',
];

/**
 * An import that binds nothing, from a module whose path matches `source`.
 * @param {string} source a regex, escaped for an esquery selector
 */
function bareImportOf(source) {
  return {
    selector: `ImportDeclaration[specifiers.length=0][source.value=/^(${source})/]`,
    message:
      'An import that binds nothing runs only for its side effects, which the build may drop. Import what you use.',
  };
}

export default defineConfig(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/.astro/**',
      'packages/api-client/src/schema.d.ts',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    files: ['**/*.{js,ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
  },

  // Type-aware rules: ESLint asks the TypeScript compiler about types, which plain syntax
  // rules can't see. Slower, so only the rules worth it.
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        // Every TypeScript project in the workspace; a linted file must belong to one.
        project: [
          './apps/*/tsconfig.json',
          './apps/web/e2e/tsconfig.json',
          './packages/*/tsconfig.json',
          './packages/theme/tsconfig.node.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // APIs marked @deprecated (they disappear in the next major version).
      '@typescript-eslint/no-deprecated': 'error',
      // A promise nobody awaits or handles: its failure would vanish silently. Mark
      // intentional fire-and-forget calls with `void`.
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  // Tiny config files outside any TypeScript project: nothing there needs type information.
  {
    ...tseslint.configs.disableTypeChecked,
    files: ['vitest.config.ts', 'packages/core/vitest.config.ts'],
  },

  // core and theme must run unchanged in a Web Worker, Node and React Native.
  {
    files: ['packages/core/**/*.ts', 'packages/theme/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        ...browserApis.map((name) => ({
          name,
          message: 'Shared packages must not use browser APIs. Go through an interface instead.',
        })),
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-*', 'react/*'], message: 'No React in shared packages.' },
            { group: ['dexie', 'dexie/*'], message: 'Storage goes through an interface.' },
          ],
        },
      ],
    },
  },

  // core is marked `"sideEffects": false`, so a production build drops any core module whose
  // exports go unused, along with whatever it does when imported. Dev and tests don't
  // tree-shake, so code that relies on import-time effects would vanish only in the build.
  {
    files: ['**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', bareImportOf('@pillowfund\\/core')] },
  },
  {
    files: ['packages/core/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        bareImportOf('@pillowfund\\/core|\\.\\.?\\/'),
        {
          selector: 'Program > ExpressionStatement',
          message:
            'Core modules must not run code when imported: the build may drop them. Export a function the app calls instead.',
        },
      ],
    },
  },

  {
    files: ['apps/web/**/*.{ts,tsx}'],
    // Playwright's tests and config run in Node, not in the app.
    ignores: ['apps/web/e2e/**', 'apps/web/playwright.config.ts'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['buttonVariants'] },
      ],
      'no-restricted-imports': [
        'error',
        { name: 'cn', message: "Use cn from '@/lib/utils' (it knows the theme's font sizes)." },
      ],
    },
  },

  // Plain scripts served as-is, before the app bundle loads.
  {
    files: ['apps/web/public/**/*.js'],
    languageOptions: { globals: { ...globals.browser }, sourceType: 'script' },
  },

  prettier,
);
