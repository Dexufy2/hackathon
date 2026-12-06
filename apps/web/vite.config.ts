import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// https://vite.dev/config/
// envDir is the repo root, so the one .env there (see .env.example) also sets VITE_API_URL for the web app.
// The test block runs Vitest in jsdom with Testing Library's matchers (vitest.setup.ts). Vitest empties CSS by default;
// index.css is kept so constants/theme.test.ts can read the Signboard tokens as text.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  envDir: '../..',
  resolve: { tsconfigPaths: true, alias: { '@civic/core': fileURLToPath(new URL('../../packages/core/src/index.ts', import.meta.url)) } },
  server: { port: Number(process.env.WEB_PORT || loadEnv(mode, '../..', 'WEB_PORT').WEB_PORT || 5173), strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    css: { include: [/src\/index\.css/] },
  },
}));
