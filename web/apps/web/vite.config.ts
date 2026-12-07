import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

// In development the API runs locally (`just dev`); in production CloudFront serves
// the app and `/api/*` from one origin, so the app always calls relative `/api` URLs.
const apiTarget = process.env.PILLOWFUND_API_URL ?? 'http://localhost:5080';

// The policy production will send (from CloudFront, in build step 9). `vite preview` sends it
// too, so a built app can be checked under it. The dev server can't: Vite injects inline
// scripts for hot reload.
export const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/**
 * HTTPS for the `:lan` scripts. Another device reaches us at http://192.168.x.x, which isn't a
 * secure context, and browsers hide crypto.randomUUID and Web Crypto outside one. localhost
 * counts as secure, so plain `dev` and `preview` stay on HTTP. The certificate comes from
 * `just lan-cert` (mkcert) and lives in the git-ignored .certs/ at the repo root.
 */
function lanHttps() {
  if (process.env.PILLOWFUND_HTTPS !== '1') return undefined;
  const dir = fileURLToPath(new URL('../../../.certs/', import.meta.url));
  if (!existsSync(`${dir}lan.pem`)) {
    throw new Error('No LAN certificate in .certs/. Run `just lan-cert` first.');
  }
  return { cert: readFileSync(`${dir}lan.pem`), key: readFileSync(`${dir}lan-key.pem`) };
}
// Spread in only when present: the option is optional, so it may not be set to `undefined`.
const https = lanHttps();
const httpsOption = https ? { https } : {};

export default defineConfig({
  plugins: [
    react(),
    // React Compiler: memoizes components and hooks at build time, so we don't write
    // useMemo/useCallback by hand. ESLint's react-hooks rules flag code it can't optimize.
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Radix dialogs' scroll lock adds CSS in a way the CSP blocks; see the file for why.
      'react-style-singleton': fileURLToPath(
        new URL('./src/lib/styleSingleton.ts', import.meta.url),
      ),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    ...httpsOption,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
    },
  },
  preview: {
    port: 4173,
    ...httpsOption,
    headers: { 'Content-Security-Policy': contentSecurityPolicy },
  },
  build: {
    sourcemap: true,
    // Never inline assets as data: URIs (Vite inlines files under 4 KB by default, which
    // catches small font subsets); the CSP only allows fonts from our own origin.
    assetsInlineLimit: 0,
  },
});
