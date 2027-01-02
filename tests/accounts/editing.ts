import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';

export const dialog = (page: Page) => page.locator('dialog[open]');
export const status = (page: Page) => page.locator('[data-save-status]');
export const myMaps = (page: Page) => page.getByRole('region', { name: 'My maps' });
/** The account asks by itself after ten seconds without a change. */
export const later = (page: Page, seconds = 11) => page.clock.fastForward(seconds * 1000);

/** What is in a project's file, by name. Enough of the zip format for the files that the editor writes. */
export function unzip(zip: Buffer): Record<string, Buffer> {
  const files: Record<string, Buffer> = {}, end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let i = 0, at = zip.readUInt32LE(end + 16); i < zip.readUInt16LE(end + 10); i++) {
    const [way, size, name, extra, note, from] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28), data = zip.subarray(start, start + size);
    files[zip.toString('utf8', at + 46, at + 46 + name)] = way ? inflateRawSync(data) : data;
    at += 46 + name + extra + note;
  }
  return files;
}

export interface Online { id: string; name: string; maps: number; deleted: number | null }
export const online = async (page: Page) => ((await (await page.request.get('/api/my/projects')).json()) as { projects: Online[] }).projects;
/** The pictures on the maps of a project as it is online, in their order. */
export async function things(page: Page, name: string): Promise<string[]> {
  const p = (await online(page)).find((o) => o.name === name && o.deleted === null);
  if (!p) return ['no such project'];
  const files = unzip(await (await page.request.get(`/api/my/projects/${p.id}`)).body());
  return Object.keys(files).filter((f) => /^maps\/[^/]+\/map\.json$/.test(f)).flatMap((f) => (JSON.parse(files[f].toString()) as { objects: { asset: string }[] }).objects.map((o) => o.asset));
}

export async function newProject(page: Page, name: string): Promise<void> {
  await myMaps(page).getByRole('button', { name: 'New project' }).click();
  await dialog(page).getByRole('textbox').fill(name);
  await page.keyboard.press('Enter');
  await dialog(page).locator('label.template-card').first().click();
  await dialog(page).locator('button.primary').click();
  await expect(myMaps(page)).toBeHidden();
}

/** Sets a thing from the Library on the map, `x` and `y` in pixels from the middle of it. */
export async function place(page: Page, asset: string, x: number, y: number): Promise<void> {
  const tile = page.locator(`aside.library .asset-tile[data-asset="${asset}"]`);
  if (!(await tile.isVisible())) await page.locator('aside.library [data-tab-button="object"]').click();
  await tile.click({ timeout: 20_000 }).catch(async (e) => {
    const soon = (q: Promise<unknown>) => Promise.race([q.catch((x) => String(x).slice(0, 200)), new Promise((ok) => setTimeout(() => ok('HANGS'), 6000))]);
    const how = () => page.evaluate(async () => {
      const real = (window as any).__pwClock?.builtins ?? window;
      let n = 0; const t = () => { n++; real.requestAnimationFrame.call(window, t); }; real.requestAnimationFrame.call(window, t);
      await new Promise((ok) => real.setTimeout.call(window, ok, 3000));
      const gl = document.querySelector('main.stage canvas') as HTMLCanvasElement, c = (gl.getContext('webgl2') as WebGL2RenderingContext | null);
      return { frames3s: n, seen: document.visibilityState, focus: document.hasFocus(), lost: c?.isContextLost() ?? 'none', error: c?.getError(), status: document.querySelector('[data-save-status]')?.textContent };
    });
    console.log('\n@@ STUCK', JSON.stringify(await soon(how())));
    await soon(page.bringToFront()); console.log('\n@@ after bringToFront', JSON.stringify(await soon(how())), 'click:', await soon(tile.click({ timeout: 5000 }).then(() => 'works')));
    throw e;
  });
  const box = (await page.locator('main.stage canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + x, box.y + box.height / 2 + y);
  await page.keyboard.press('v');
}

/** The map alone, all of it, with nothing picked. */
export async function photo(page: Page): Promise<Buffer> {
  await page.keyboard.press('v');
  await page.keyboard.press('ControlOrMeta+0');
  await page.mouse.move(2, 2);
  await page.waitForTimeout(700);
  return page.locator('main.stage canvas').screenshot();
}

/** How many colours a picture has: a painted map has thousands, a stage that nothing was drawn on has one. */
export const colours = (page: Page, png: Buffer) => page.evaluate(async (data) => {
  const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }));
  const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height }), on = canvas.getContext('2d')!;
  on.drawImage(picture, 0, 0);
  return new Set(new Uint32Array(on.getImageData(0, 0, canvas.width, canvas.height).data.buffer)).size;
}, png.toString('base64'));

/** A folder with a picture that nobody else has. */
async function artFolder(page: Page, name: string): Promise<string> {
  const png = await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!;
    for (const [i, x] of [...crypto.getRandomValues(new Uint8Array(16))].entries()) {
      g.fillStyle = `hsl(${x * 1.4} 90% 50%)`;
      g.fillRect((i % 4) * 16, Math.floor(i / 4) * 16, 16, 16);
    }
    return c.toDataURL().split(',')[1];
  }), dir = mkdtempSync(join(tmpdir(), 'own-art-'));
  writeFileSync(join(dir, `${name}.png`), Buffer.from(png, 'base64'));
  return dir;
}

/** Chooses a folder with such a picture for the Library, up to the window that asks about it. */
export async function chooseArt(page: Page, name: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add art folder…' }).click();
  // Not waited for: with a folder, Playwright hands over the files and begins to listen for them at the same time, and now and
  // then waits for ever in Safari's engine for what has come already.
  void (await chooser).setFiles(await artFolder(page, name)).catch(() => {});
  await expect(dialog(page).getByRole('button', { name: 'Add' })).toBeVisible();
}
