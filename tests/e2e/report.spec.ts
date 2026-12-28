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

test("the app's version and system are filled in, also for a second report", async ({ page }) => {
  let sent = '';
  await page.route('**/api/report', (route) => {
    sent = route.request().postDataBuffer()!.toString();
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/report/?version=0.10.1&system=Mac');
  const version = page.getByLabel('App version'), system = page.getByLabel('Your system');
  await expect(version).toHaveValue('0.10.1');
  await expect(system).toHaveValue('Mac');
  await page.getByLabel('Tell us about it').fill('The map is upside down');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await page.getByRole('button', { name: 'Report something else' }).click();
  expect(sent).toMatch(/name="version"\r\n\r\n0\.10\.1\r\n/);
  expect(sent).toMatch(/name="system"\r\n\r\nMac\r\n/);
  await expect(page.getByLabel('Tell us about it')).toHaveValue('');
  await expect(version).toHaveValue('0.10.1');
  await expect(system).toHaveValue('Mac');
});

for (const query of ['', '?version=%3Cb%3E1%3C%2Fb%3E&system=Amiga', '?version=0.10.1.2.3&system=mac', '?version=0.10&system=']) {
  test(`nothing is filled in from "${query}"`, async ({ page }) => {
    await page.goto(`/report/${query}`);
    await expect(page.getByLabel('App version')).toHaveValue('');
    await expect(page.getByLabel('Your system')).toHaveValue('');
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
