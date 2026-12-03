import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// In development the API runs locally (`just dev`); in production CloudFront serves
// the app and `/api/*` from one origin, so the app always calls relative `/api` URLs.
const apiTarget = process.env.PILLOWFUND_API_URL ?? 'http://localhost:5080';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: false },
    },
  },
  build: {
    sourcemap: true,
  },
});
