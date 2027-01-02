import { expect, test } from '@playwright/test';
import { keep, kept, logIn, myId, someone } from './people';

test('shows the account, and leads to the login without one', async ({ page }) => {
  await page.goto('/account/');
  await expect(page).toHaveURL('/login/?to=account');
  const name = someone();
  await logIn(page, name, 'account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByText('0 of 10 projects · 0 of 100 MB')).toBeVisible();
});

test('a second way to log in leads to the same account', async ({ page, browser }) => {
  const name = someone(), other = someone('Discord-Mira');
  await logIn(page, name, 'account');
  await page.getByRole('link', { name: 'Add Discord' }).click();
  await page.getByLabel('Name').fill(other);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/account/');
  await expect(page.getByRole('listitem').filter({ hasText: 'Discord' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add Discord' })).toHaveCount(0);

  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto('/login/?to=account');
  await elsewhere.getByRole('link', { name: 'Continue with Discord' }).click();
  await elsewhere.getByLabel('Name').fill(other);
  await elsewhere.getByRole('button', { name: 'Continue' }).click();
  await expect(elsewhere.getByRole('heading', { level: 1 })).toHaveText(name);

  const third = await (await browser.newContext()).newPage();
  await logIn(third, someone('Tom'), 'account');
  await third.getByRole('link', { name: 'Add Discord' }).click();
  await third.getByLabel('Name').fill(other);
  await third.getByRole('button', { name: 'Continue' }).click();
  await expect(third.getByRole('alert')).toContainText('belongs to another account');
});

test('logging out ends it here or everywhere', async ({ page, browser }) => {
  const name = someone(), open = async () => { const p = await (await browser.newContext()).newPage(); await logIn(p, name, 'account'); return p; };
  const two = await open(), three = await open();
  await logIn(page, name, 'account');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect((await page.request.get('/api/my/account')).status()).toBe(401);
  await page.goBack();
  await expect(page).toHaveURL('/login/?to=account');
  await two.reload();
  await two.getByRole('button', { name: 'Log out everywhere' }).click();
  await expect(two).toHaveURL('/');
  await three.reload();
  await expect(three).toHaveURL('/login/?to=account');
});

test('logging out asks when something is only here', async ({ page }) => {
  await logIn(page, someone(), 'account');
  const id = await myId(page), mine = [`account:${id}:copy:p:w`, `account:${id}:kept:settings.json`], rest = ['account:other:copy:p:w', 'pack-haunted-valley'];
  await keep(page, [...mine, ...rest]);
  const ask = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(ask).toContainText('Some changes are only in this browser. Log out and lose them?');
  await ask.getByRole('button', { name: 'Cancel' }).click();
  expect((await kept(page)).sort()).toEqual([...mine, ...rest].sort());
  expect((await page.request.get('/api/my/account')).status()).toBe(200);
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await ask.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/');
  expect((await kept(page)).sort()).toEqual(rest.sort());
});

test('deleting needs the name, and then nothing is left', async ({ page }) => {
  const name = someone();
  await logIn(page, name, 'account');
  const id = await myId(page);
  await keep(page, [`account:${id}:copy:p:w`]);
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  const ask = page.getByRole('dialog'), yes = ask.getByRole('button', { name: 'Delete for good' });
  await ask.getByRole('textbox').fill('Mira');
  await expect(yes).toBeDisabled();
  await ask.getByRole('textbox').fill(name);
  await yes.click();
  await expect(page).toHaveURL('/');
  expect([await kept(page), (await page.request.get('/api/my/account')).status()]).toEqual([[], 401]);
  await logIn(page, name, 'account');
  expect(await myId(page)).not.toBe(id);
});

test('another name', async ({ page, context }) => {
  const name = someone(), next = someone('Ash');
  await logIn(page, name, 'account');
  const other = await context.newPage();
  await other.goto('/account/');
  const change = async (to: string, button = 'Save') => {
    await page.getByRole('button', { name: 'Change name…' }).click();
    const ask = page.getByRole('dialog');
    await expect(ask.getByLabel('Name')).toHaveValue(await page.getByRole('heading', { level: 1 }).innerText());
    await ask.getByLabel('Name').fill(to);
    await ask.getByRole('button', { name: button }).click();
  };
  await change('Tom', 'Cancel');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await change(`  ${next} `);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(next);
  await expect(other.getByRole('heading', { level: 1 })).toHaveText(next);
  await page.route('**/api/my/account', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.fallback()));
  await change('Tom');
  await expect(page.getByRole('alert')).toContainText("couldn't be reached");
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(next);
});

test('deleting after the login has ended does not say that it is done', async ({ page }) => {
  const name = someone();
  await logIn(page, name, 'account');
  const id = await myId(page);
  await page.evaluate(() => { new BroadcastChannel('map-maker').onmessage = (e) => { document.title = JSON.stringify(e.data); }; });
  await page.request.post('/api/my/logout', { data: {}, headers: { Origin: new URL(page.url()).origin, 'X-Account': id } });
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill(name);
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('alert')).toContainText("You're logged out, so nothing was deleted.");
  await expect(page).toHaveURL('/account/');
  await expect(page).toHaveTitle(/Your account/);
  await page.getByRole('button', { name: 'Log out everywhere' }).click();
  await expect(page.getByRole('alert')).toContainText('Your other logins go on.');
  await logIn(page, name, 'account');
  expect(await myId(page)).toBe(id);
});

test('a login is added to the account that the page shows', async ({ page, context }) => {
  const name = someone();
  await logIn(page, name, 'account');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  const other = await context.newPage();
  await other.request.post('/api/my/logout', { data: {}, headers: { Origin: new URL(page.url()).origin } });
  await logIn(other, someone('Tom'), 'account');
  await page.getByRole('link', { name: 'Add Discord' }).click();
  await expect(page).toHaveURL('/account/?problem=other');
  await expect(page.getByRole('alert')).toContainText('Another account is open in this browser now, so nothing was added.');
});

test('says so when the server does not answer, and tries again', async ({ page }) => {
  await logIn(page, someone(), 'account');
  await page.route('**/api/my/account', (r) => r.abort());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText("couldn't be reached");
  await page.unroute('**/api/my/account');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('of 10 projects')).toBeVisible();
});
