import { defineConfig, devices } from '@playwright/test';

const port = 26108;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  testIgnore: '**/offline-network.spec.ts',
  fullyParallel: false,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: process.env.CHROMIUM_PATH
      ? {
          executablePath: process.env.CHROMIUM_PATH,
          args: ['--no-sandbox'],
        }
      : undefined,
  },
  webServer: {
    command:
      'PORT=26108 BASE_PATH=/ pnpm --filter @workspace/bagpipe-abc-converter run dev -- --host 127.0.0.1',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
