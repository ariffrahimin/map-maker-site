// Makes the landing page's pictures from Map Maker itself: finished maps that come with the app, exported at
// 70 px per square (<id>.png), and the editor with Ashdown Manor open (editor.png, 1440 x 900 at twice the detail).
// Run from a checkout of roll20-map-maker (it uses that repo's Playwright), with its test preview running:
//   npx vite build --mode test && npx vite preview --mode test --port 4173 &
//   cp <this file> tools/_showcase.mjs && node tools/_showcase.mjs <out dir> && rm tools/_showcase.mjs
// The site's images are those PNGs as WebP: the manor 1680 px wide and the other maps 1200 at quality 82, the
// editor 1920 at 84. public/og.jpg is the top of the manor, 1200 x 630.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const MAPS = ['ashdown-manor', 'sunken-crypt', 'glimmer-cave', 'alder-bridge', 'greywatch-keep', 'millbrook', 'oasis-ruins', 'bog-hut', 'crossing-inn', 'forest-crossroads', 'snowbound-watchtower', 'under-hollow'];
const out = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' });
await page.goto('http://localhost:4173/');
await page.waitForFunction(() => window.__app?.ready && window.__shell && window.__templates);
await page.evaluate(() => window.__shell.actions.startBlank());
await page.locator('section.start-screen').waitFor({ state: 'hidden' });

// The editor first, as a tester would get there: name the project, then a new map from the manor's card.
const closed = () => page.locator('dialog[open]').waitFor({ state: 'detached' });
await page.evaluate(() => { void window.__shell.actions.renameProject(); });
await page.locator('dialog[open] input').fill('The Ashdown affair');
await page.keyboard.press('Enter');
await closed();
await page.keyboard.press('Control+n');
await page.locator('dialog label.template-card[data-template="ashdown-manor"]').click();
await page.locator('dialog button.primary').click();
await closed();
await page.evaluate(() => window.__app.renderer.settled());
await page.locator('aside button', { hasText: /^Furniture$/ }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/editor.png` });
console.log('editor');

for (const id of MAPS) {
  const b64 = await page.evaluate(async (id) => {
    const app = window.__app;
    app.setDoc(window.__templates.TEMPLATES.find((t) => t.id === id).build());
    app.refresh();
    await app.renderer.settled();
    const r = await window.__export.prepareExport(app, { kind: 'image', ppg: 70, format: 'png' });
    let s = '';
    for (let i = 0; i < r.data.length; i += 0x8000) s += String.fromCharCode(...r.data.subarray(i, i + 0x8000));
    return btoa(s);
  }, id);
  writeFileSync(`${out}/${id}.png`, Buffer.from(b64, 'base64'));
  console.log(id);
}
await browser.close();
