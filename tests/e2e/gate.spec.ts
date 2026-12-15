import { test, expect, type Page } from '@playwright/test';

const WRONG = "That code isn't known here. Check it and try again.";
const LOCKOUT = 'Too many tries. Wait ten minutes and try again.';
const NOT_READY = "The downloads aren't ready yet. Please try again later.";

const body = (name = 'Sam', files: unknown[] | null = null) => ({
  name,
  version: '0.1.0',
  files: files ?? [
    { platform: 'mac', sizeBytes: 22769251 },
    { platform: 'windows', sizeBytes: 21281846 },
  ],
});
const json = (status: number, data: unknown) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(data),
});

async function mock(
  page: Page,
  o: { session?: { status: number; data: unknown }; unlock?: { status: number; data: unknown } | 'fail'; version?: { status: number; data: unknown } | 'hang' } = {},
) {
  const posts: string[] = [];
  let locked = 0;
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const m = route.request().method();
    if (url.pathname === '/api/session') {
      const s = o.session ?? { status: 401, data: { error: 'signed-out' } };
      return route.fulfill(json(s.status, s.data));
    }
    if (url.pathname === '/api/version') {
      if (o.version === 'hang') return; // never answers
      const v = o.version ?? { status: 503, data: { error: 'not-ready' } };
      return route.fulfill(json(v.status, v.data));
    }
    if (url.pathname === '/api/unlock' && m === 'POST') {
      posts.push(route.request().postData() ?? '');
      if (o.unlock === 'fail') return route.abort('failed');
      const u = o.unlock ?? { status: 401, data: { error: 'unknown' } };
      return route.fulfill(json(u.status, u.data));
    }
    if (url.pathname === '/api/lock' && m === 'POST') {
      locked++;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill(json(404, {}));
  });
  return { posts, lockCount: () => locked };
}

const gate = (page: Page) => page.locator('#gate');

test('signed out: locked, version shown', async ({ page }) => {
  await mock(page, { version: { status: 200, data: { version: '0.1.0' } } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('#hero-version')).toHaveText('test build 0.1.0');
  await expect(page.locator('#unlock')).toBeEnabled();
});

test('unlock button enables even when /api/version never answers', async ({ page }) => {
  await mock(page, { version: 'hang' });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('#unlock')).toBeEnabled();
});

test('version 503 leaves plain test build', async ({ page }) => {
  await mock(page);
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('#hero-version')).toHaveText('test build');
});

test('wrong code: posts as typed, shows message, keeps text and focus', async ({ page }) => {
  const m = await mock(page);
  await page.goto('/');
  await expect(page.locator('#unlock')).toBeEnabled();
  await page.locator('#code').fill('ember wyvern 4821');
  await page.locator('#code').press('Enter');
  await expect(gate(page)).toHaveAttribute('data-state', 'wrong');
  await expect(page.locator('#gate-message')).toHaveText(WRONG);
  await expect(page.locator('#code')).toHaveValue('ember wyvern 4821');
  await expect(page.locator('#code')).toBeFocused();
  expect(m.posts).toEqual(['{"code":"ember wyvern 4821"}']);
});

test('429 shows the lockout message', async ({ page }) => {
  await mock(page, { unlock: { status: 429, data: { error: 'locked' } } });
  await page.goto('/');
  await page.locator('#code').fill('ember wyvern 4821');
  await page.locator('#code').press('Enter');
  await expect(gate(page)).toHaveAttribute('data-state', 'throttled');
  await expect(page.locator('#gate-message')).toHaveText(LOCKOUT);
});

test('400 on empty input is treated as a wrong code', async ({ page }) => {
  await mock(page, { unlock: { status: 400, data: { error: 'bad-request' } } });
  await page.goto('/');
  await expect(page.locator('#unlock')).toBeEnabled();
  await page.locator('#unlock').click();
  await expect(gate(page)).toHaveAttribute('data-state', 'wrong');
  await expect(page.locator('#gate-message')).toHaveText(WRONG);
});

test('successful unlock shows welcome, downloads, sizes, guide', async ({ page }) => {
  await mock(page, { unlock: { status: 200, data: body() } });
  await page.goto('/');
  await page.locator('#code').fill('EMBER-WYVERN-4821');
  await page.locator('#unlock').click();
  await expect(gate(page)).toHaveAttribute('data-state', 'unlocked');
  await expect(page.locator('#gate-unlocked .gate-lead')).toHaveText('The seal is broken. Welcome, Sam.');
  await expect(page.locator('a[data-download="mac"]')).toBeVisible();
  await expect(page.locator('a[data-download="windows"]')).toBeVisible();
  await expect(page.locator('[data-version]')).toHaveText('0.1.0');
  await expect(page.locator('[data-size="mac"]')).toHaveText('22 MB');
  await expect(page.locator('[data-size="windows"]')).toHaveText('20 MB');
  await expect(page.locator('#gate-unlocked a[href="/guide"]').first()).toBeVisible();
  await expect(page.locator('#gate-not-ready')).toBeHidden();
});

test('tester name is inserted as text, never markup', async ({ page }) => {
  const evil = '<img src=x onerror=alert(1)>';
  await mock(page, { session: { status: 200, data: body(evil) } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'unlocked');
  await expect(page.locator('#welcome-name')).toHaveText(evil);
  await expect(page.locator('#welcome-name img')).toHaveCount(0);
});

test('existing session opens unlocked without typing', async ({ page }) => {
  await mock(page, { session: { status: 200, data: body('Mira') } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'unlocked');
  await expect(page.locator('#welcome-name')).toHaveText('Mira');
});

test('no files means not-ready, downloads hidden', async ({ page }) => {
  await mock(page, { session: { status: 200, data: body('Sam', []) } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'not-ready');
  await expect(page.locator('#gate-not-ready')).toContainText(NOT_READY);
  await expect(page.locator('a[data-download="mac"]')).toBeHidden();
  await expect(page.locator('a[data-download="windows"]')).toBeHidden();
});

test('only one platform also means not-ready', async ({ page }) => {
  await mock(page, { session: { status: 200, data: body('Sam', [{ platform: 'mac', sizeBytes: 5 }]) } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'not-ready');
});

test('Seal it again posts lock and returns to locked with empty input', async ({ page }) => {
  const m = await mock(page, { session: { status: 200, data: body() } });
  await page.goto('/');
  await expect(gate(page)).toHaveAttribute('data-state', 'unlocked');
  await page.locator('#lock').click();
  await expect(gate(page)).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('#code')).toHaveValue('');
  await expect(page.locator('#gate-message')).toBeHidden();
  expect(m.lockCount()).toBe(1);
});

test('network failure on unlock shows not-ready message and stays usable', async ({ page }) => {
  await mock(page, { unlock: 'fail' });
  await page.goto('/');
  await page.locator('#code').fill('ember wyvern 4821');
  await page.locator('#code').press('Enter');
  await expect(page.locator('#gate-message')).toHaveText(NOT_READY);
  await expect(gate(page)).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('#unlock')).toBeEnabled();
  await expect(page.locator('#code')).toHaveValue('ember wyvern 4821');
});
