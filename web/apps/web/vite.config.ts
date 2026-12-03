import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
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

export default defineConfig({
  plugins: [
    react(),
    // React Compiler: memoizes components and hooks at build time, so we don't write
    // useMemo/useCallback by hand. ESLint's react-hooks rules flag code it can't optimize.
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
    },
  },
  preview: {
    port: 4173,
    headers: { 'Content-Security-Policy': contentSecurityPolicy },
  },
  build: {
    sourcemap: true,
    // Never inline assets as data: URIs (Vite inlines files under 4 KB by default, which
    // catches small font subsets); the CSP only allows fonts from our own origin.
    assetsInlineLimit: 0,
  },
});
