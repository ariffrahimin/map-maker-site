import { expect, test, type BrowserContext, type Page, type Request } from '@playwright/test';
import { chooseArt, colours, dialog, later, myMaps, newProject, online, photo, place, status, things } from './editing';
import { continueWith, kept, logIn, myId, someone } from './people';

// The editor as it goes online, with the real functions behind it. Everything here is done as a GM does it.
test.setTimeout(Number(process.env.EACH ?? 60_000));

/** A window with this person logged in and My maps open, on a clock that the test moves. */
async function enter(context: BrowserContext, name: string, first = false): Promise<Page> {
  const page = await context.newPage();
  await page.clock.install();
  // An editor that broke while starting leaves nothing else to go by.
  page.on('pageerror', (e) => console.log(`In the page: ${e.message}`));
  if (first) await logIn(page, name); else await page.goto('/editor/');
  await expect(myMaps(page)).toBeVisible({ timeout: 20_000 });
  return page;
}
const open = async (page: Page, name: string) => {
  await myMaps(page).getByRole('button', { name: `Open ${name}`, exact: true }).click();
  // The first time it brings the packs too, and GitHub's machines can be slow.
  await expect(myMaps(page)).toBeHidden({ timeout: 20_000 });
};
const BARREL = 'starter:barrel', CRATE = 'starter:crate';

test('from the login page to a saved map', async ({ page }) => {
  await page.goto('/login/');
  await continueWith(page, 'Discord', someone());
  await expect(myMaps(page)).toContainText('No maps yet', { timeout: 20_000 });
  await newProject(page, 'Crypt');
  await place(page, BARREL, 0, 0);
  await expect(status(page)).toHaveText('Saving…');
  // Nothing more to do: on the real clock it is saved by itself.
  await expect(status(page)).toHaveText('Saved', { timeout: 20_000 });
  expect(await things(page, 'Crypt')).toEqual([BARREL]);
  await page.reload();
  await open(page, 'Crypt');
  await expect(status(page)).toHaveText('Saved');
});

test('the same map in another browser, own and pack art', async ({ context, browser }) => {
  const name = someone(), page = await enter(context, name, true);
  await newProject(page, 'Glade');
  await chooseArt(page, 'owl');
  await dialog(page).locator('[name=pxPerSquare]').fill('32');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await dialog(page).getByRole('button', { name: 'OK' }).click();
  const own = await page.locator('aside.library .asset-tile[data-asset^="user:"]').first().getAttribute('data-asset');
  await place(page, own!, -120, -60);
  await page.getByRole('button', { name: 'Art packs…' }).click();
  await dialog(page).getByRole('button', { name: /^Download/ }).click();
  await expect(dialog(page)).toContainText('In your Library');
  await page.keyboard.press('Escape');
  await page.fill('[data-library-search]', 'test circle');
  await place(page, 'pack:small-pack:test-circle', 120, 60);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  expect(await things(page, 'Glade')).toEqual([own, 'pack:small-pack:test-circle']);

  const there = await enter(await browser.newContext(), name, true);
  await open(there, 'Glade');
  await page.reload();
  await open(page, 'Glade');
  const seen = await photo(page);
  expect(await colours(page, seen)).toBeGreaterThan(1000);
  expect((await photo(there)).equals(seen)).toBe(true);
  expect(await kept(there)).toContain('pack-small-pack.zip');
  await later(there, 60);
  await expect(status(there)).toHaveText('Saved');
  await there.context().close();
});

test('two windows', async ({ context }) => {
  const one = await enter(context, someone(), true);
  await newProject(one, 'Keep');
  await place(one, BARREL, 0, 0);
  await one.keyboard.press('ControlOrMeta+s');
  await expect(status(one)).toHaveText('Saved');
  const two = await enter(context, '');
  await open(two, 'Keep');
  await place(two, CRATE, 90, 0);
  await later(two);
  await expect(status(two)).toHaveText('Saved');
  await place(one, CRATE, -90, 0);
  await place(one, CRATE, -90, 90);
  await later(one);
  await expect(dialog(one)).toContainText('This project was changed in another window.');
  await dialog(one).getByRole('button', { name: 'Keep mine as a copy' }).click();
  await expect(status(one)).toHaveText('Saved');
  expect([await things(one, 'Keep'), await things(one, 'Keep (copy)')]).toEqual([[BARREL, CRATE], [BARREL, CRATE, CRATE]]);
});

test('the connection cut in the middle of a save, and the answer lost', async ({ context }) => {
  const page = await enter(context, someone(), true);
  await newProject(page, 'Keep');
  await place(page, BARREL, 0, 0);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  // The website takes the save, but its answer never comes.
  let lost = 0;
  await page.route('**/api/my/projects/*', async (r) => {
    if (r.request().method() !== 'PUT' || lost++) return r.fallback();
    await r.fetch();
    await r.abort('connectionreset');
  });
  await place(page, CRATE, 90, 0);
  await later(page);
  await expect(status(page)).toHaveText('Not online: kept on this computer');
  expect([lost, await things(page, 'Keep')]).toEqual([1, [BARREL, CRATE]]);
  await place(page, CRATE, -90, 0);
  await later(page, 31);
  await expect(status(page)).toHaveText('Saved');
  await expect(dialog(page)).toHaveCount(0);
  expect(await things(page, 'Keep')).toEqual([BARREL, CRATE, CRATE]);

  // No line at all, and the window closed meanwhile: the next visit brings it online.
  await context.setOffline(true);
  await place(page, BARREL, 0, 90);
  await later(page);
  await expect(status(page)).toHaveText('Not online: kept on this computer');
  await page.close();
  await context.setOffline(false);
  const next = await enter(context, '');
  await expect(myMaps(next)).toContainText('of 10 projects');
  const left = next.getByRole('button', { name: 'Go on with it' });
  // The save that the closing window sent last may have waited for the line and come through: then nothing is left to offer.
  if (await left.isVisible()) await left.click(); else await open(next, 'Keep');
  await expect(status(next)).toHaveText('Saved');
  expect(await things(next, 'Keep')).toEqual([BARREL, CRATE, CRATE, BARREL]);
});

test('a login that ended', async ({ context }) => {
  const name = someone(), page = await enter(context, name, true);
  await newProject(page, 'Keep');
  await place(page, BARREL, 0, 0);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  await context.clearCookies();
  await place(page, CRATE, 90, 0);
  await later(page);
  await expect(dialog(page)).toContainText("You're logged out. Your work is kept on this computer.");
  const popup = page.waitForEvent('popup');
  await dialog(page).getByRole('button', { name: 'Log in' }).click();
  await continueWith(await popup, 'Google', name);
  await expect(status(page)).toHaveText('Saved');
  await expect(dialog(page)).toHaveCount(0);
  expect(await things(page, 'Keep')).toEqual([BARREL, CRATE]);
});

test('logged in again in another tab, by the usual way', async ({ context }) => {
  const name = someone(), page = await enter(context, name, true);
  await newProject(page, 'Keep');
  await context.clearCookies();
  await place(page, BARREL, 0, 0);
  await later(page);
  await expect(dialog(page)).toContainText("You're logged out. Your work is kept on this computer.");
  await logIn(await context.newPage(), name);
  await expect(status(page)).toHaveText('Saved', { timeout: 20_000 });
  await expect(dialog(page)).toHaveCount(0);
});

test('an account deleted on the website leaves the work of another one alone', async ({ context }) => {
  const page = await enter(context, someone(), true), tab = await context.newPage(), old = someone('Old');
  await newProject(page, 'Keep');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  await logIn(tab, old, 'window');
  await tab.goto('/account/');
  await place(page, BARREL, 0, 0);
  await tab.getByRole('button', { name: 'Delete my account…' }).click();
  await tab.getByRole('dialog').getByRole('textbox').fill(old);
  await tab.getByRole('button', { name: 'Delete for good' }).click();
  await expect(tab).toHaveURL('/');
  await expect.poll(async () => (await kept(page)).filter((k) => k.includes(':copy:')).length).toBe(1);
  await expect(page).toHaveURL(/\/editor\/$/);
  await expect(status(page)).not.toHaveText('Saved');
});

test('the profile: another name, a second login, and out with work that is not saved yet', async ({ context, browser }) => {
  const name = someone(), next = someone('Ash'), discord = someone('Discord');
  const page = await enter(context, name, true);
  await newProject(page, 'Crypt');
  await place(page, BARREL, 0, 0);
  const circle = (who: string) => page.locator('nav.tool-rail').getByRole('button', { name: `${who}, your account` });
  await circle(name).click();
  await page.getByRole('menuitem', { name: 'Profile' }).click();
  const profile = page.getByRole('dialog', { name: 'Profile' });
  await profile.getByRole('button', { name: 'Change name…' }).click();
  await page.locator('dialog[open]').last().getByLabel('Name').fill(next);
  await page.keyboard.press('Enter');
  await expect(profile.getByRole('heading', { level: 2 })).toHaveText(next);
  const opened = page.waitForEvent('popup');
  await profile.getByRole('button', { name: 'Add Discord' }).click();
  const window = await opened;
  await window.getByLabel('Name').fill(discord);
  await window.getByRole('button', { name: 'Continue' }).click();
  await expect(window.getByRole('heading', { level: 1 })).toHaveText("You're logged in");
  await expect(profile.locator('[data-login=discord]')).toContainText('In use');
  await page.keyboard.press('Escape');
  await place(page, CRATE, 60, 60);
  await circle(next).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login\/$/);
  expect((await kept(page)).filter((k) => k.startsWith('account:'))).toEqual([]);

  const elsewhere = await (await browser.newContext()).newPage();
  await elsewhere.goto('/login/');
  await continueWith(elsewhere, 'Discord', discord);
  await expect(myMaps(elsewhere)).toBeVisible({ timeout: 20_000 });
  await expect(myMaps(elsewhere).getByRole('button', { name: `${next}, your account` })).toBeVisible();
  expect(await things(elsewhere, 'Crypt')).toEqual([BARREL, CRATE]);
});

test('an account deleted from the editor, with a second window open', async ({ context }) => {
  const name = someone(), page = await enter(context, name, true), id = await myId(page);
  await newProject(page, 'Crypt');
  await place(page, BARREL, 0, 0);
  await later(page);
  await expect(status(page)).toHaveText('Saved');
  const other = await enter(context, name);
  await open(other, 'Crypt');
  await place(other, CRATE, 60, 60);
  await page.locator('nav.tool-rail').getByRole('button', { name: `${name}, your account` }).click();
  await page.getByRole('menuitem', { name: 'Profile' }).click();
  await page.getByRole('button', { name: 'Delete my account…' }).click();
  await page.getByLabel('Type your name').fill(name);
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page).toHaveURL(/\/login\/$/);
  await expect(other).toHaveURL(/\/login\/$/);
  await expect.poll(async () => (await kept(page)).filter((k) => k.startsWith('account:'))).toEqual([]);
  await logIn(page, name);
  await expect(myMaps(page)).toContainText('No maps yet', { timeout: 20_000 });
  expect(await myId(page)).not.toBe(id);
});

test('a new version in the middle of work', async ({ context }) => {
  const page = await enter(context, someone(), true);
  await newProject(page, 'Keep');
  await page.route('**/api/my/**', async (r) => {
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), 'x-editor': 'ffffffffff' } });
  });
  await place(page, BARREL, 0, 0);
  await later(page);
  await expect(page.getByText('new version')).toBeVisible();
  await place(page, CRATE, 90, 0);
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(myMaps(page)).toBeVisible({ timeout: 20_000 });
  expect(await things(page, 'Keep')).toEqual([BARREL, CRATE]);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('two accounts see nothing of each other', async ({ context, browser }) => {
  const page = await context.newPage(), asked = new Set<string>();
  page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/my/')) asked.add(`${r.method()} ${u.pathname}`); });
  await logIn(page, someone());
  await newProject(page, 'Secret');
  await chooseArt(page, 'owl');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await dialog(page).getByRole('button', { name: 'OK' }).click();
  await place(page, (await page.locator('aside.library .asset-tile[data-asset^="user:"]').first().getAttribute('data-asset'))!, 0, 0);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  await page.keyboard.press('ControlOrMeta+,');
  await dialog(page).getByRole('button', { name: 'Dark' }).click();
  await page.keyboard.press('Escape');
  await expect.poll(() => [...asked].some((a) => a.startsWith('PUT /api/my/kept/'))).toBe(true);
  await expect.poll(async () => (await (await page.request.get('/api/my/kept')).json()).items.length).toBe(1);

  const them = await (await browser.newContext()).newPage();
  await logIn(them, someone('Tom'));
  const origin = new URL(page.url()).origin, whole = [...asked].filter((a) => a.split('/').length > 4);
  expect(whole.map((a) => a.replace(/\/[^/]+$/, '')).sort()).toEqual(['PUT /api/my/kept', 'PUT /api/my/pictures', 'PUT /api/my/projects']);
  for (const address of new Set(whole.map((a) => a.split(' ')[1]))) {
    for (const method of ['GET', 'DELETE']) {
      const res = await them.request.fetch(address, { method, headers: { Origin: origin } });
      // Deleting a kept file that isn't there is no fault, and touches nobody else's.
      if (method === 'GET' || address.includes('/projects/')) expect([address, method, res.status()]).toEqual([address, method, 404]);
      expect(await res.text()).not.toContain('Secret');
    }
  }
  expect(await online(them)).toEqual([]);
  expect((await (await them.request.get('/api/my/kept')).json()).items).toEqual([]);
  // The first one has all of it still.
  for (const address of new Set(whole.map((a) => a.split(' ')[1]))) expect([address, (await page.request.get(address)).status()]).toEqual([address, 200]);
  await them.context().close();
});

for (const evening of (process.env.EVENINGS ?? '42').split(',')) test(`30 minutes of random work in two windows, one account (${evening})`, async ({ context }, info) => {
  test.setTimeout(Number(process.env.EACH ?? 150_000));
  // The same each time; another number tries another evening.
  let seed = Number(evening);
  const random = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  interface Window { page: Page; project: string; has: string[]; offline: boolean }
  const windows: Window[] = [];
  // A jump of the clock takes no time for the website: a save on its way would seem to be without an answer for a minute.
  const sending = new Map<Page, Set<Request>>();
  const watch = (page: Page) => {
    const now = new Set<Request>();
    sending.set(page, now);
    page.on('request', (r) => { if (r.method() === 'PUT') now.add(r); });
    page.on('requestfinished', (r) => now.delete(r));
    page.on('requestfailed', (r) => now.delete(r));
    return page;
  };
  const jump = async (page: Page, seconds?: number) => {
    await expect.poll(() => sending.get(page)!.size, { timeout: 15_000 }).toBe(0);
    await later(page, seconds);
  };
  for (const [i, project] of ['North', 'South'].entries()) {
    const page = watch(await enter(context, someone(), i === 0));
    await newProject(page, project);
    windows.push({ page, project, has: [], offline: false });
  }
  const steps: string[] = [];
  const settled = async (w: Window) => {
    await w.page.keyboard.press('ControlOrMeta+s');
    await expect(status(w.page), steps.join(', ')).toHaveText('Saved', { timeout: 15_000 });
  };
  const line = async (w: Window, off: boolean) => {
    w.offline = off;
    if (off) await w.page.route('**/api/my/**', (r) => r.abort());
    else await w.page.unroute('**/api/my/**');
  };
  const row = (w: Window) => myMaps(w.page).getByRole('listitem').filter({ hasText: w.project }).getByRole('button', { name: 'Go on with it' });
  const choose = async (w: Window, answer: string) => {
    await myMaps(w.page).getByRole('button', { name: `Open ${w.project}`, exact: true }).click();
    await dialog(w.page).getByRole('button', { name: answer }).click();
  };
  const toMaps = async (w: Window) => {
    await w.page.click('[data-menu="file"]');
    await w.page.getByRole('menuitem', { name: 'My maps' }).click();
    await expect(myMaps(w.page)).toBeVisible();
  };
  for (let minute = 0; minute < 30; minute++) {
    const w = windows[random(2)], what = random(12), say = (s: string) => steps.push(`${w.project} ${s}`);
    if (what < 5) {
      say('places');
      for (let n = random(3); n >= 0; n--) {
        const asset = [BARREL, CRATE][random(2)];
        await place(w.page, asset, random(300) - 150, random(200) - 100);
        w.has.push(asset);
      }
    } else if (what === 5) {
      say(w.offline ? 'is back online' : 'goes offline');
      await line(w, !w.offline);
    } else if (what === 6) {
      say('saves');
      await w.page.keyboard.press('ControlOrMeta+s');
    } else if (what === 7 && w.has.length) {
      say('undoes nothing it should keep');
      await place(w.page, BARREL, 0, 0);
      await w.page.keyboard.press('ControlOrMeta+z');
    } else if (what >= 10) {
      // To My maps and back in the same window, by the copy, or by the card with a look at the one online first.
      say('closes and opens');
      await jump(w.page);
      await expect(status(w.page), steps.join(', ')).toHaveText(/^(Saved|Not online: kept on this computer)$/);
      const waits = (await status(w.page).textContent()) !== 'Saved';
      if (!waits && w.offline) await line(w, false);
      await toMaps(w);
      if (!waits) await open(w.page, w.project);
      else {
        await expect(row(w), steps.join(', ')).toBeVisible();
        if (random(2)) {
          steps.push('(by the copy)');
          await row(w).click();
        } else {
          steps.push('(by the card)');
          const again = myMaps(w.page).getByRole('button', { name: 'Try again' });
          await expect(again).toBeVisible();
          await line(w, false);
          await again.click();
          await expect(again).toBeHidden();
          // One that never was online has no card yet.
          if (!(await online(w.page)).some((p) => p.name === w.project)) await row(w).click();
          else {
            await choose(w, 'Open the one online');
            await expect(myMaps(w.page)).toBeHidden();
            await toMaps(w);
            await choose(w, 'Go on with the changes');
          }
        }
      }
      await expect(myMaps(w.page)).toBeHidden();
      await expect(w.page).toHaveTitle(new RegExp(`— ${w.project} —`));
    } else {
      // Killed, like in a crash, and opened again: what is ten seconds old has to be there.
      say('dies and opens');
      await jump(w.page);
      await expect(status(w.page), steps.join(', ')).toHaveText(/^(Saved|Not online: kept on this computer)$/);
      w.offline = false;
      await w.page.close({ runBeforeUnload: false });
      w.page = watch(await enter(context, ''));
      await expect(myMaps(w.page)).toContainText('of 10 projects');
      if (await row(w).count()) {
        steps.push('(finds a copy)');
        if (random(2)) await row(w).click(); else await choose(w, 'Go on with the changes');
      } else await open(w.page, w.project);
      await expect(myMaps(w.page)).toBeHidden();
      await expect(w.page).toHaveTitle(new RegExp(`— ${w.project} —`));
    }
    for (const x of windows) await jump(x.page, 1 + random(59));
  }
  info.annotations.push({ type: 'steps', description: steps.join(', ') });
  for (const w of windows) {
    if (w.offline) await line(w, false);
    await settled(w);
    expect(await things(w.page, w.project), steps.join(', ')).toEqual(w.has);
  }
  expect((await online(windows[0].page)).map((p) => p.name).sort()).toEqual(['North', 'South']);
});
