import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Every test file starts with its own empty data folder (see vitest.setup.ts), so no test writes into apps/api/.data.
export default defineConfig({
  resolve: { alias: { '@civic/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)) } },
  test: { setupFiles: ['./vitest.setup.ts'] },
});
