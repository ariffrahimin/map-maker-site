import { readdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 401, body: '{}' }));
});

test('has the headline, sections, images and footer', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Paint the battle map. Drop it into Roll20.');
  for (const id of ['craft', 'maps', 'rooms', 'packs', 'workshop', 'latest', 'gate']) {
    await expect(page.locator(`section#${id}`)).toBeVisible();
  }
  const imgs = page.locator('img');
  expect(await imgs.count()).toBe(10);
  for (let i = 0; i < 10; i++) {
    expect(((await imgs.nth(i).getAttribute('alt')) ?? '').length).toBeGreaterThan(0);
  }
  const footer = page.locator('footer');
  await expect(footer).toContainText('Map Maker, a battle-map painter in early testing.');
  await expect(footer).toContainText('Not affiliated with Roll20.');
  await expect(footer.locator('span').nth(0)).toHaveText('Map Maker, a battle-map painter in early testing.');
  await expect(footer.locator('span').nth(1)).toHaveText('Not affiliated with Roll20.');
});

test('no request leaves the origin', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect([...hosts]).toEqual(['localhost:4174']);
});

test('the newest releases show, straight from the change log', async ({ page }) => {
  const versions = readdirSync('content/changelog').map((f) => f.replace('.md', '')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse();
  await page.goto('/');
  const entries = page.locator('#latest .latest-entry');
  await expect(entries).toHaveCount(3);
  await expect(page.locator('#latest .release-version')).toHaveText(versions.slice(0, 3));
  await entries.first().getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/changelog/${versions[0].replaceAll('.', '\\.')}/$`));
});

test('every picture loads', async ({ page }) => {
  await page.goto('/');
  for (const img of await page.locator('img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  }
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('gate is locked with a disabled button before any script runs', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#gate')).toHaveAttribute('data-state', 'loading');
    await expect(page.locator('#gate-locked')).toBeVisible();
    await expect(page.locator('#gate-unlocked')).toBeHidden();
    await expect(page.locator('#unlock')).toBeDisabled();
  });
});
test('fits a phone and keeps touch targets large', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const sel of ['#code', '#unlock']) {
    const box = await page.locator(sel).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test('header links point to their sections', async ({ page }) => {
  await page.goto('/');
  for (const id of ['craft', 'maps', 'rooms', 'packs', 'workshop', 'gate']) {
    const link = page.locator(`nav a[href="#${id}"]`);
    await expect(link).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
});
