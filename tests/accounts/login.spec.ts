import { expect, test } from '@playwright/test';
import { continueWith, logIn, someone } from './people';

test('a new person is in after two clicks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('banner').getByRole('link', { name: 'Log in' }).click();
  const name = someone('龍');
  await continueWith(page, 'Google', name);
  await expect(page).toHaveURL('/editor/');
  const res = await page.request.get('/api/my/account');
  expect(await res.json()).toMatchObject({ name, plan: 'free', logins: ['google'], used: { projects: 0, bytes: 0 } });
  const [cookie, ...more] = (await page.context().cookies()).filter((c) => c.name.startsWith('__Host-'));
  expect(more).toEqual([]);
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
});

test('Cancel leads back with words, and the next try works', async ({ page }) => {
  await page.goto('/login/');
  await page.getByRole('link', { name: 'Continue with Discord' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('alert')).toHaveText('You cancelled. Choose a way to log in.');
  await continueWith(page, 'Discord', someone());
  await expect(page).toHaveURL('/editor/');
});

test('of two tabs the later one gets in, and the other one says why not', async ({ page, context }) => {
  const other = await context.newPage(), start = async (p: typeof page) => { await p.goto('/login/'); await p.getByRole('link', { name: 'Continue with Google' }).click(); };
  await start(page);
  await start(other);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Please try again');
  await other.getByRole('button', { name: 'Continue' }).click();
  await expect(other).toHaveURL('/editor/');
});

test('someone who is logged in goes straight on', async ({ page }) => {
  await logIn(page, someone());
  await page.goto('/login/');
  await expect(page).toHaveURL('/editor/');
  await page.goto('/login/?to=account');
  await expect(page).toHaveURL('/account/');
  await page.goto('/login/?problem=stale');
  await expect(page.getByRole('alert')).toContainText('Please try again');
});

test('a window for logging in again stays, tells the others and says it can close', async ({ page, context }) => {
  const name = someone();
  await logIn(page, name);
  await page.goto('/');
  await page.evaluate(() => { new BroadcastChannel('map-maker').onmessage = (e) => { document.title = String(e.data); }; });
  const other = await context.newPage();
  await other.goto('/login/?to=window');
  await expect(other.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
  await continueWith(other, 'Google', name);
  await expect(other.getByRole('heading', { level: 1 })).toHaveText("You're logged in");
  await expect(page).toHaveTitle('login');
});

test('a window that adds a login tells the others, and says when that failed', async ({ page, context }) => {
  const name = someone(), discord = someone('Discord');
  await logIn(page, name, 'account');
  await page.goto('/');
  const heard = await page.evaluateHandle(() => { const all: string[] = []; new BroadcastChannel('map-maker').onmessage = (e) => { all.push(String(e.data)); }; return all; });
  const add = async () => {
    const other = await context.newPage();
    await other.goto('/api/login/discord?to=add-window');
    await other.getByLabel('Name').fill(discord);
    await other.getByRole('button', { name: 'Continue' }).click();
    return other;
  };
  await expect((await add()).getByRole('heading', { level: 1 })).toHaveText("You're logged in");
  await expect.poll(() => heard.jsonValue()).toEqual(['login']);

  await page.request.post('/api/my/logout', { data: {}, headers: { Origin: new URL(page.url()).origin } });
  await logIn(page, someone('Tom'), 'account');
  await page.goto('/');
  const again = await page.evaluateHandle(() => { const all: string[] = []; new BroadcastChannel('map-maker').onmessage = (e) => { all.push(String(e.data)); }; return all; });
  const failed = await add();
  await expect(failed.getByRole('heading', { level: 1 })).toHaveText("That didn't work");
  await expect(failed.getByRole('alert')).toContainText('belongs to another account');
  expect(await again.jsonValue()).toEqual([]);
});

test('the login page works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/login/');
  for (const way of ['Google', 'Discord']) expect((await page.getByRole('link', { name: `Continue with ${way}` }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  expect((await page.getByRole('banner').boundingBox())!.height).toBeLessThan(70); // one line
});

test('no other site may show the login or the account inside its own pages', async ({ request }) => {
  for (const path of ['/login/', '/login/done/', '/account/']) {
    const h = (await request.get(path)).headers();
    expect([path, h['content-security-policy'], h['x-frame-options']]).toEqual([path, "frame-ancestors 'none'", 'DENY']);
  }
});
