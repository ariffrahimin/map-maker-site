import { test, expect, type Page } from '@playwright/test';

const answer = (page: Page, status: number, body: unknown) => page.route('**/api/version', (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
const order = (page: Page) => page.locator('.get h2').allTextContents();

test('shows the version and sizes that are really there', async ({ page }) => {
  await answer(page, 200, { version: '9.8.7', files: [{ platform: 'mac', sizeBytes: 22769251 }, { platform: 'windows', sizeBytes: 21281846 }] });
  await page.goto('/download/');
  await expect(page.locator('[data-version]')).toHaveText('9.8.7');
  await expect(page.locator('[data-platform="mac"] .note')).toHaveText('macOS 11 or later, 22 MB');
  await expect(page.locator('[data-platform="windows"] .note')).toHaveText('Windows 10 or 11, 20 MB');
});

for (const [name, status, body] of [['GitHub does not answer', 503, { error: 'not-ready' }], ['the answer makes no sense', 200, { files: 'none' }]] as const) {
  test(`both downloads stay when ${name}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await answer(page, status, body);
    await page.goto('/download/');
    await page.waitForLoadState('networkidle');
    for (const p of ['windows', 'mac']) await expect(page.locator(`a[href="/api/download/${p}"]`)).toBeVisible();
    await expect(page.locator('[data-platform="mac"] .note')).toHaveText('macOS 11 or later');
    await expect(page.locator('[data-version]')).toHaveText(/^\d+\.\d+\.\d+$/);
    expect(errors).toEqual([]);
  });
}

test.describe('on a Mac', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15' });
  test('its download comes first', async ({ page }) => {
    await answer(page, 503, {});
    await page.goto('/download/');
    await expect.poll(() => order(page)).toEqual(['Mac', 'Windows']);
  });
});

test.describe('elsewhere', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' });
  test('Windows comes first, and the help opens', async ({ page }) => {
    await answer(page, 503, {});
    await page.goto('/download/');
    expect(await order(page)).toEqual(['Windows', 'Mac']);
    await page.getByText('Windows shows a warning').click();
    await expect(page.getByText('Run anyway')).toBeVisible();
  });
});
