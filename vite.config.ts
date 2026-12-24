import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { brandDefine } from './scripts/brand.mjs';

// The owner/admin app is a small SPA served from /app/ (hash routes, so Cloudflare serves it as a plain static file
// and it costs no Worker requests). Public pages are server-rendered by the Worker instead.
export default defineConfig({
  root: 'web',
  base: '/app/',
  define: brandDefine,
  plugins: [preact()],
  build: { outDir: '../dist/app', emptyOutDir: true },
  server: { proxy: { '/api': 'http://localhost:8788', '/auth': 'http://localhost:8788', '/media': 'http://localhost:8788' } },
});
