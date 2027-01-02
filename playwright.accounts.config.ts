import { defineConfig } from '@playwright/test';

/**
 * The site with its functions, on Cloudflare's own server: see tests/server/start.mjs.
 * BROWSER=chrome, edge, firefox or safari tries another browser, over https, without which Safari keeps no login.
 */
const USE = { chrome: { channel: 'chrome' }, edge: { channel: 'msedge' }, firefox: { browserName: 'firefox' }, safari: { browserName: 'webkit' } } as const;
const browser = process.env.BROWSER as keyof typeof USE | undefined, at = `${browser ? 'https' : 'http'}://localhost:4175`;

export default defineConfig({
  testDir: 'tests/accounts',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  use: { baseURL: at, ignoreHTTPSErrors: true, ...(browser && USE[browser]) },
  webServer: {
    command: 'npm run build && npm run serve:accounts',
    env: browser ? { HTTPS: '1' } : {},
    url: at,
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 240_000,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
