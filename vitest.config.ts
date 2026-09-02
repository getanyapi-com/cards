import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts on purpose: the Cloudflare plugin rewrites the
// environment for a Worker build and refuses to run under the test runner.
export default defineConfig({
  resolve: {
    alias: { '@shared': fileURLToPath(new URL('./src/shared', import.meta.url)) },
  },
  test: { include: ['src/**/*.test.ts'] },
});
