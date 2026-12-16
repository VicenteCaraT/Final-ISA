import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './src/test/javascript/playwright',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60000,
  outputDir: 'target/playwright/results',
  reporter: [['list'], ['html', { outputFolder: 'target/playwright/report', open: 'never' }]],
  use: {
    testIdAttribute: 'data-cy',
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
