import { defineConfig } from '@playwright/test';

/** The site with its functions, on Cloudflare's own server: see tests/server/start.mjs. */
export default defineConfig({
  testDir: 'tests/accounts',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4175' },
  webServer: {
    command: 'npm run build && npm run serve:accounts',
    url: 'http://localhost:4175',
    reuseExistingServer: false,
    timeout: 240_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
