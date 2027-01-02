import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { artFolder, dialog, later, myMaps, newProject, online, photo, place, status, things } from './editing';
import { continueWith, kept, logIn, someone } from './people';

// The editor as it goes online, with the real functions behind it. Everything here is done as a GM does it.
test.setTimeout(Number(process.env.EACH ?? 60_000));

/** A window with this person logged in and My maps open, on a clock that the test moves. */
async function enter(context: BrowserContext, name: string, first = false): Promise<Page> {
  const page = await context.newPage();
  await page.clock.install();
  if (first) await logIn(page, name); else await page.goto('/editor/');
  await expect(myMaps(page)).toBeVisible({ timeout: 20_000 });
  return page;
}
const open = async (page: Page, name: string) => {
  await myMaps(page).getByRole('button', { name: `Open ${name}`, exact: true }).click();
  await expect(myMaps(page)).toBeHidden();
};
const BARREL = 'starter:barrel', CRATE = 'starter:crate';

for (let n = 0; n < 12; n++) test(`cut ${n}`, async ({ context }) => {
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
  const keys = (p: Page) => p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('map-maker'); r.onsuccess = () => ok(r.result); });
    const k = await new Promise<IDBValidKey[]>((ok) => { const r = db.transaction('kv').objectStore('kv').getAllKeys(); r.onsuccess = () => ok(r.result); });
    db.close();
    return JSON.stringify({ copies: k.map(String).filter((x) => x.includes(':copy:')).map((x) => x.split(':').pop()!.slice(0, 6)), locks: (await navigator.locks.query()).held!.map((l) => l.name!.slice(0, 16)) });
  });
  const next = await enter(context, '');
  const early = await keys(next);
  const seen = await next.getByText('Changes that are only on this computer').waitFor({ timeout: 5000 }).then(() => 'shown ', () => 'HIDDEN');
  console.log('##', seen, 'online', (await things(next, 'Keep')).length, 'of 4', 'early', early, 'late', await keys(next));
});
