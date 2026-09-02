import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The app is mounted at getanyapi.com/cards, so every asset URL carries the prefix.
export default defineConfig({
  base: '/cards/',
  plugins: [react(), cloudflare()],
  resolve: {
    alias: { '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)) },
  },
  test: { include: ['src/**/*.test.ts'] },
});
