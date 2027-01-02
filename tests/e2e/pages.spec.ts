import { readdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { readPacks } from '../../tools/site/content.mjs';

const packs = readPacks('.').packs.map((p: { id: string }) => `/art-packs/${p.id}/`);

const PAGES = ['/', '/features/', '/maps/', '/art-packs/', ...packs, '/download/', '/guide/', '/guide/testing/', '/report/', '/login/', '/login/done/', '/account/', '/privacy/', '/terms/', '/changelog/', '/changelog/0.10.0/'];
/** Read from top to bottom rather than browsed, so these may be longer. */
const LONG = ['/privacy/', '/terms/', '/guide/', '/guide/testing/', '/changelog/0.10.0/'];
const SIZES = { computer: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, body: '{}' }));
});

const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

for (const [name, size] of Object.entries(SIZES)) {
  for (const url of PAGES) {
    test(`${url} is whole, short and fits on a ${name}`, async ({ page }) => {
      const faults: string[] = [], hosts = new Set<string>();
      page.on('pageerror', (e) => faults.push(e.message));
      page.on('request', (r) => hosts.add(new URL(r.url()).host));
      page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/')) faults.push(`${r.status()} ${r.url()}`); });
      await page.setViewportSize(size);
      await page.goto(url);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('header .brand')).toBeVisible();
      if (!LONG.includes(url)) expect(await page.evaluate(() => document.documentElement.scrollHeight / innerHeight)).toBeLessThanOrEqual(3.2);
      expect(await width(page)).toBeLessThanOrEqual(size.width);
      for (const img of await page.locator('img:visible').all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
        expect(await img.getAttribute('alt')).not.toBeNull();
      }
      if (name === 'phone') {
        await page.setViewportSize({ width: 360, height: 740 });
        expect(await width(page)).toBeLessThanOrEqual(360);
      }
      expect(faults).toEqual([]);
      expect([...hosts]).toEqual(['localhost:4174']);
    });
  }
}

test('every link and picture on every page leads somewhere', async ({ page, request }) => {
  const targets = new Set<string>();
  const urls = [...PAGES, ...readdirSync('content/changelog').map((f) => `/changelog/${f.replace('.md', '')}/`)];
  for (const url of urls) {
    await page.goto(url);
    for (const to of await page.locator('a[href], img[src]').evaluateAll((els) => els.map((el) => el.getAttribute('href') ?? el.getAttribute('src')!))) targets.add(new URL(to, page.url()).href);
  }
  expect(targets.size).toBeGreaterThan(150);
  for (const to of targets) {
    if (to.includes('/api/') || to.endsWith('/editor/')) continue; // tests/accounts opens those
    expect(new URL(to).host, to).toBe('localhost:4174');
    expect((await request.get(to)).status(), to).toBe(200);
  }
});

test('the header says where you are', async ({ page }) => {
  await page.goto('/art-packs/haunted-valley/');
  await expect(page.locator('header [aria-current]')).toHaveText('Art packs');
});

for (const scripts of [true, false]) {
  test.describe(scripts ? 'on a phone' : 'on a phone without scripts', () => {
    test.use({ viewport: SIZES.phone, javaScriptEnabled: scripts });
    test('the menu opens and leads to each page', async ({ page }) => {
      for (const [link, title] of [['Features', 'What you can do with it'], ['Maps', 'Maps and rooms'], ['Art packs', 'Art packs']]) {
        await page.goto('/');
        const to = page.locator('header').getByRole('link', { name: link, exact: true });
        await expect(to).toBeHidden();
        await page.getByText('Menu', { exact: true }).click();
        expect((await to.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await to.click();
        await expect(page.locator('h1')).toHaveText(title);
      }
    });
  });
}

test('an old link still arrives', async ({ page }) => {
  for (const [from, to] of [['/#gate', '/download/'], ['/#maps', '/maps/'], ['/#craft', '/features/']]) {
    await page.goto('about:blank');
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  }
});

test('a wrong address says so', async ({ page }) => {
  const res = await page.goto('/no-such-page/');
  expect(res!.status()).toBe(404);
});
