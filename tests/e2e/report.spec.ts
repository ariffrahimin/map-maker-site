import { test, expect, type Page } from '@playwright/test';

const words = (page: Page) => page.getByLabel('Tell us about it');
const button = (page: Page) => page.getByRole('button', { name: 'Send' });
const answer = (page: Page, status: number, body: unknown) => page.route('**/api/report', (r) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));

test('a report is sent without leaving the page', async ({ page }) => {
  let body = '';
  await page.route('**/api/report', async (r) => { body = r.request().postDataBuffer()!.toString('latin1'); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto('/');
  await page.locator('footer').getByRole('link', { name: 'Report something' }).click();
  await page.getByLabel('An idea').check();
  await words(page).fill('Hex grids, please');
  await page.getByLabel('Your system').selectOption('Mac');
  await page.getByLabel('Screenshot').setInputFiles('public/img/kitchen.webp');
  await button(page).click();
  await expect(page.getByRole('heading', { name: 'Thank you, it has arrived' })).toBeFocused();
  await expect(page.locator('form')).toBeHidden();
  await expect(page).toHaveURL(/\/report\/$/);
  for (const part of ['idea', 'Hex grids, please', 'Mac', 'kitchen.webp']) expect(body).toContain(part);
  await page.getByRole('button', { name: 'Report something else' }).click();
  await expect(words(page)).toHaveValue('');
  await expect(words(page)).toBeFocused();
});

for (const [name, arrange, said] of [
  ['the site says no', (p: Page) => answer(p, 503, { error: "Your report couldn't be sent." }), "couldn't be sent"],
  ['the site cannot be reached', (p: Page) => p.route('**/api/report', (r) => r.abort()), "couldn't be sent"],
  ['the answer is no answer', (p: Page) => p.route('**/api/report', (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad</h1>' })), "couldn't be sent"],
] as const) {
  test(`what was written stays when ${name}`, async ({ page }) => {
    await arrange(page);
    await page.goto('/report/');
    await words(page).fill('It broke');
    await button(page).click();
    await expect(page.getByRole('alert')).toContainText(said);
    await expect(words(page)).toHaveValue('It broke');
    await expect(button(page)).toBeEnabled();
  });
}

test('one press sends one report', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/report', async (r) => { sent++; await new Promise((f) => setTimeout(f, 300)); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.goto('/report/');
  await words(page).fill('It broke');
  await page.locator('form').evaluate((f: HTMLFormElement) => { f.requestSubmit(); f.requestSubmit(); });
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  expect(sent).toBe(1);
});

test('a picture that is too large is caught before it is sent', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/report', (r) => { sent++; return r.abort(); });
  await page.goto('/report/');
  await words(page).fill('It broke');
  await page.getByLabel('Screenshot').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(8 * 1024 * 1024 + 1) });
  await button(page).click();
  await expect(page.getByRole('alert')).toContainText('8 MB');
  expect(sent).toBe(0);
});

test('nobody meets the trap for bots', async ({ page }) => {
  await page.goto('/report/');
  await expect(page.locator('[name="website"]')).toBeHidden();
  await words(page).focus();
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); await expect(page.locator('[name="website"]')).not.toBeFocused(); }
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('the form still goes to the right place', async ({ page }) => {
    let asked = '';
    await page.route('**/api/report', (r) => { asked = `${r.request().method()} ${r.request().headers()['content-type']}`; return r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Thank you</h1>' }); });
    await page.goto('/report/');
    await words(page).fill('It broke');
    await button(page).click();
    await expect(page.locator('h1')).toHaveText('Thank you');
    expect(asked).toMatch(/^POST multipart\/form-data/);
  });
});
