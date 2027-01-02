import { defineConfig } from '@playwright/test';

/**
 * The site with its functions, on Cloudflare's own server: see tests/server/start.mjs.
 * BROWSER=chrome, edge, firefox or safari tries another browser, over https, without which Safari keeps no login.
 */
const USE = { chrome: { channel: 'chrome' }, edge: { channel: 'msedge' }, firefox: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true, ...JSON.parse(process.env.PREFS || '{}') } } }, safari: { browserName: 'webkit' } } as const;
const browser = process.env.BROWSER as keyof typeof USE | undefined, at = `${browser ? 'https' : 'http'}://localhost:4175`;

export default defineConfig({
  testDir: 'tests/accounts',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  // Playwright's own build of Safari's engine now and then stops drawing a page that is loaded anew, and loses sight of it.
  // The real Safari took more than a thousand reloads in a row without that.
  retries: browser === 'safari' ? 2 : 0,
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
