import { defineConfig, devices } from '@playwright/test';

const PORT = 4322;
const baseURL = `http://127.0.0.1:${PORT}`;
const CROSS_BROWSER = /[\\/](a11y|home|projects|journey|not-found|contact)\.spec\.ts$/;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  // Unbounded parallel browsers starve each other on one machine and time out at random.
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  // Every behaviour is tested in Chromium (no-WebGL paths are stubbed there too). Firefox and
  // WebKit run only what catches engine differences: accessibility, layout, keyboard and the
  // end-to-end journeys. The rest repeated the same logic at 2.5× the time.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: CROSS_BROWSER },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: CROSS_BROWSER },
  ],
  // Tests run against the production build, as GitHub Pages serves it.
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
