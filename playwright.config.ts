import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

// End-to-end flows in a real browser against the dev servers (web 5173, API 8787). A server already running on those
// ports is reused as it is; one started here keeps its projects in a temp folder, never in apps/api/.data. Every flow
// runs at the design size, 1440 × 900, and again at 1280 × 800, the smallest desktop the layout must still fit.
// Flows never start a real AI job: anything that would call Bedrock is mocked with page.route inside the spec.

const E2E_DATA_DIR = join(tmpdir(), 'civic-zero-e2e-data');

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-1440', use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } } },
    { name: 'desktop-1280', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
    env: { CIVIC_DATA_DIR: E2E_DATA_DIR },
  },
});
