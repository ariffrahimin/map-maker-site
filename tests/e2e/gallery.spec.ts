import { test, expect, type Page } from '@playwright/test';
import { readMaps } from '../../tools/site/content.mjs';

type Card = { name: string; kind: string; line: string };
const site: { maps: Card[]; rooms: Card[] } = readMaps('.');
const [MAPS, ROOMS] = [site.maps.length, site.rooms.length], deep = site.maps.filter((m) => m.kind === 'deep').map((m) => m.name);

const chip = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const count = (page: Page, what: string) => page.locator(`${what}:visible`).count();

test('the maps page shows one kind at a time', async ({ page }) => {
  await page.goto('/maps/');
  expect(await count(page, '[data-map]')).toBe(MAPS);
  expect(await count(page, '.room')).toBe(0);
  await chip(page, 'Caves and crypts').click();
  expect(await count(page, '[data-map]')).toBe(deep.length);
  await expect(chip(page, 'Caves and crypts')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(1);
  await chip(page, 'Rooms').click();
  expect([await count(page, '[data-map]'), await count(page, '.room')]).toEqual([0, ROOMS]);
  await chip(page, 'All maps').click();
  expect(await count(page, '[data-map]')).toBe(MAPS);
});

test("the pack's page shows one group of pieces at a time", async ({ page }) => {
  await page.goto('/art-packs/haunted-valley/');
  expect([await count(page, '[data-map]'), await count(page, '.room'), await count(page, '.pieces li')]).toEqual([2, 5, 0]);
  await chip(page, 'Graveyard (16)').click();
  expect([await count(page, '[data-map]'), await count(page, '.pieces li')]).toEqual([0, 16]);
  for (const img of await page.locator('.pieces img:visible').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  }
});

test('everything shows when the script is blocked, broken or switched off', async ({ page, browser }) => {
  const whole = async (p: Page) => {
    await p.goto('http://localhost:4174/maps/');
    await expect.poll(async () => [await count(p, '[data-map]'), await count(p, '.room'), await count(p, '.chips')]).toEqual([MAPS, ROOMS, 0]);
    await p.goto('http://localhost:4174/art-packs/haunted-valley/');
    await expect.poll(() => count(p, '.pieces li')).toBe(100);
  };
  await page.route('**/site.js', (route) => route.abort());
  await whole(page);
  await page.unroute('**/site.js');
  await page.route('**/site.js', (route) => route.fulfill({ status: 500, body: '' }));
  await whole(page);
  const off = await browser.newContext({ javaScriptEnabled: false });
  await whole(await off.newPage());
  await off.close();
});

test.describe('a large map', () => {
  const dialog = (page: Page) => page.getByRole('dialog');
  const title = (page: Page) => dialog(page).getByRole('heading');
  const card = (page: Page, name: string) => page.locator(`[data-map][data-name="${name}"]`);

  test('opens over the page, and steps through what is shown', async ({ page }) => {
    await page.goto('/maps/');
    await chip(page, 'Caves and crypts').click();
    const [first, second] = deep, last = deep.at(-1)!;
    await card(page, first).click();
    await expect(title(page)).toHaveText(first);
    await expect(dialog(page)).toContainText(site.maps.find((m) => m.name === first)!.line);
    await expect.poll(() => dialog(page).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
    await dialog(page).getByRole('button', { name: 'Next map' }).click();
    await expect(title(page)).toHaveText(second);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(title(page)).toHaveText(last);
    await page.keyboard.press('ArrowRight');
    await expect(title(page)).toHaveText(first);
    await dialog(page).getByRole('button', { name: 'Previous map' }).click();
    await expect(title(page)).toHaveText(last);
  });

  const ways: [string, (page: Page) => Promise<unknown>][] = [
    ['its button', (page) => dialog(page).getByRole('button', { name: 'Close' }).click()],
    ['Escape', (page) => page.keyboard.press('Escape')],
    ['a click outside', (page) => page.mouse.click(4, 4)],
    ['the Back button', (page) => page.goBack()],
  ];
  for (const [name, size] of [['computer', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }], ['phone held sideways', { width: 740, height: 360 }]] as const) {
    test(`closes in four ways on a ${name} without losing the place`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/features/');
      await page.goto('/maps/');
      const bog = card(page, 'Bog Hut');
      for (const [way, close] of ways) {
        await bog.scrollIntoViewIfNeeded();
        const before = await page.evaluate(() => scrollY);
        await bog.focus();
        await page.keyboard.press('Enter');
        await expect(title(page), way).toHaveText('Bog Hut');
        expect(await dialog(page).evaluate((d) => d.scrollHeight <= d.clientHeight && d.getBoundingClientRect().width <= innerWidth), way).toBe(true);
        await close(page);
        await expect(dialog(page), way).toBeHidden();
        await expect(page, way).toHaveURL(/\/maps\/$/);
        await expect(bog, way).toBeFocused();
        expect(await page.evaluate(() => scrollY), way).toBe(before);
      }
      await page.waitForTimeout(100);
      await page.goBack();
      await expect(page).toHaveURL(/\/features\/$/);
    });
  }

  for (const [width, height] of [[667, 375], [740, 360], [844, 390], [1024, 600], [360, 560], [768, 1024]]) {
    test(`fits a ${width} x ${height} screen, and the map is still large`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/maps/');
      await card(page, 'Millbrook').click();
      expect(await dialog(page).evaluate((d) => d.scrollHeight - d.clientHeight)).toBeLessThanOrEqual(0);
      for (const name of ['Close', 'Previous map', 'Next map']) await expect(dialog(page).getByRole('button', { name })).toBeInViewport({ ratio: 1 });
      await expect(title(page)).toBeInViewport({ ratio: 1 });
      const box = (await dialog(page).locator('img').boundingBox())!;
      expect(box.width > width * 0.6 || box.height > height * 0.6).toBe(true);
      expect(box.height).toBeGreaterThan(height * 0.25);
    });
  }

  test('a click with Ctrl still opens the picture in its own tab', async ({ page, context }) => {
    await page.goto('/maps/');
    const tab = context.waitForEvent('page');
    await card(page, 'Millbrook').click({ modifiers: ['ControlOrMeta'] });
    expect((await tab).url()).toContain('/img/maps/millbrook.webp');
    await expect(dialog(page)).toBeHidden();
  });
});
