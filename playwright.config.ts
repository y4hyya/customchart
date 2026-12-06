import { defineConfig, devices } from '@playwright/test';

import { APP_ORIGIN, APP_PORT } from './tests/support/origins.ts';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: APP_ORIGIN,
    trace: 'retain-on-failure',
  },
  webServer: {
    // Always test a fresh production build.
    command: `npm run build && npm run preview -- --port ${String(APP_PORT)} --strictPort`,
    url: APP_ORIGIN,
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
