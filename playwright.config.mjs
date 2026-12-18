import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end smoke tests for Orbit.
 *
 *   npm run test:e2e            # uses an already running app on :3000 or starts one
 *   npm run test:e2e:install    # one-time: download the Chromium build
 *
 * Environment knobs:
 *   E2E_BASE_URL                  test an already deployed/preview URL (skips the web server)
 *   E2E_MONGODB_URI               database the auto-started server should use (default orbit_marketing_e2e)
 *   PLAYWRIGHT_CHROMIUM_EXECUTABLE  use a specific Chromium/headless-shell binary
 */
const port = Number(process.env.E2E_PORT || 3000);
const baseURL = process.env.E2E_BASE_URL || `http://localhost:${port}`;
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath, args: ['--no-sandbox'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 950 } } }],
  // Start the production-style server (Express + built client + seeded demo workspace)
  // unless a base URL was supplied. Reuses an already running local server.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'bash scripts/start.sh',
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        env: {
          NODE_ENV: 'production',
          PORT: String(port),
          COOKIE_SECURE: 'false',
          COOKIE_SAME_SITE: 'lax',
          JWT_SECRET: process.env.JWT_SECRET || 'e2e-local-secret-change-me',
          MONGODB_URI: process.env.E2E_MONGODB_URI || 'mongodb://127.0.0.1:27017/orbit_marketing_e2e',
          LOG_FORMAT: 'pretty',
          LOG_LEVEL: 'warn',
          SCHEDULER_ENABLED: 'false',
        },
      },
});
