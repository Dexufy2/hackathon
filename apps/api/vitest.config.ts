import { defineConfig } from 'vitest/config';

// Every test file starts with its own empty data folder (see vitest.setup.ts), so no test writes into apps/api/.data.
export default defineConfig({
  test: { setupFiles: ['./vitest.setup.ts'] },
});
