import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 55_000,
  use: { ...devices['Desktop Chrome'], channel: 'chrome', baseURL: 'http://127.0.0.1:3917' },
  webServer: {
    command: 'pnpm start --hostname 127.0.0.1 --port 3917',
    url: 'http://127.0.0.1:3917',
    timeout: 45_000,
    reuseExistingServer: false,
  },
});
