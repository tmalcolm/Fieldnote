import { defineConfig, devices } from '@playwright/test';

const port = 26109;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/offline-network.spec.ts',
  fullyParallel: false,
  reporter: 'list',
  timeout: 180_000,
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
      'pnpm run package:offline && cd offline/server && go run . --root ../../../../generated-artifacts/fieldnote-offline/site --port 26109',
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
