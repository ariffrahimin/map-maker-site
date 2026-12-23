import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 401, body: '{}' }));
});

test('the landing page leads to the change log from the menu and the footer', async ({ page }) => {
  for (const where of ['nav', 'footer']) {
    await page.goto('/');
    await page.locator(`${where} a[href="/changelog/"]`).click();
    await expect(page.locator('h1')).toHaveText('The Change Log');
  }
});

test('lists the releases newest first and opens one', async ({ page }) => {
  await page.goto('/changelog/');
  const versions = await page.locator('.release-entry .release-version').allTextContents();
  expect(versions.slice(-4)).toEqual(['0.2.2', '0.2.1', '0.2.0', '0.1.0']);
  await page.locator('.release-entry a[href="/changelog/0.2.0/"]').click();
  await expect(page).toHaveURL(/\/changelog\/0\.2\.0\/$/);
  await expect(page.locator('h1')).toContainText('0.2.0');
  for (const h of ['New', 'Changed', 'Fixed']) await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
  await page.locator('a[rel="next"]').click();
  await expect(page.locator('h1')).toContainText('0.2.1');
});

test('every release page loads its pictures and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/changelog/');
  const links = await page.locator('.release-entry h2 a').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
  for (const url of ['/changelog/', ...links]) {
    await page.goto(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(390);
    for (const img of await page.locator('img').all()) {
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), url).toBe(true);
    }
  }
});
