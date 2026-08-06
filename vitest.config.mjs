import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@gaudi/testkit': fileURLToPath(new URL('./packages/testkit/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.mjs'],
    pool: 'forks',
    isolate: true,
    passWithNoTests: false,
  },
});
