import { defineConfig } from '@playwright/test';

// Small mobile smoke test. Uses a local production server on port 18791.
// On a machine that already has Edge/Chrome, set PLAYWRIGHT_CHANNEL=msedge or chrome.
// Otherwise run `npx playwright install chromium` once.
const channel = process.env.PLAYWRIGHT_CHANNEL;

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:18791',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    ...(channel ? { channel } : {}),
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && npm start',
    url: 'http://127.0.0.1:18791/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      GAME_NIGHT_PORT: '18791',
      HOST: '127.0.0.1',
      GAME_NIGHT_DB: ':memory:',
      GAME_NIGHT_PERSISTENT: 'false',
    },
  },
});
