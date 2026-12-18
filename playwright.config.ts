import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end UI suite (all frontend, no backend).
 *   npx playwright install chromium   (once)
 *   npm run test:e2e
 * Set PW_CHROMIUM_PATH to use an already installed Chrome/Chromium instead.
 */
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
const launchOptions = {
  executablePath,
  args: process.env.PW_SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [],
};

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    launchOptions,
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, launchOptions }, testMatch: /layout\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions }, testMatch: /layout\.spec|smoke\.spec/ },
  ],
});
