// Paints the showcase map in Map Maker's test build and saves two PNGs to the folder given as the first argument:
// showcase-map.png (export at 100 px per square) and editor.png (the editor at 1440 x 900).
// Run from a checkout of roll20-map-maker (it uses that repo's Playwright), with its test preview running:
//   npx vite build --mode test && npx vite preview --mode test --port 4173 &
//   cp <this file> tools/_showcase.mjs && node tools/_showcase.mjs <out dir> && rm tools/_showcase.mjs
// The site's images are those PNGs as WebP: the map scaled to 1680 x 1120 (quality 82), the editor at quality 85.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:4173/');
await page.waitForFunction(() => window.__app?.ready);
const b64 = await page.evaluate(async () => {
  const app = window.__app;
  const doc = window.__mapDoc.createMap({ name: 'The Crossing Inn', width: 24, height: 16, baseTexture: 'starter:grass' });
  app.setDoc(doc);
  doc.ground.slots[1] = 'starter:flagstone';
  doc.ground.slots[2] = 'starter:wood-planks';
  const mw = doc.width * 16;
  const paint = (x0, y0, x1, y1, ch) => {
    for (let my = y0 * 16; my < y1 * 16; my++) for (let mx = x0 * 16; mx < x1 * 16; mx++) {
      const i = (my * mw + mx) * 4; const w = doc.ground.weights[0];
      w[i] = 0; w[i + 1] = 0; w[i + 2] = 0; w[i + 3] = 0; w[i + ch] = 255;
    }
  };
  paint(9, 7, 17, 13, 1);
  paint(17, 8, 21, 13, 2);
  const P = (pts) => pts.map(([x, y]) => ({ x, y }));
  doc.walls.push({ id: 'hall', points: P([[9,7],[12,7],[14,7],[17,7],[17,10],[17,11],[17,13],[13.5,13],[12.5,13],[9,13],[9,7]]),
    kinds: ['wall','window','wall','wall','door','wall','wall','door','wall','wall'] });
  doc.walls.push({ id: 'room', points: P([[17,8],[19,8],[20,8],[21,8],[21,13],[17,13]]), kinds: ['wall','window','wall','wall','wall'] });
  let z = 0;
  const o = (asset, x, y, rotation = 0, scale = 1, variant) => doc.objects.push({ id: 'o' + z, asset: 'starter:' + asset, pos: { x, y }, rotation, scale, flipX: false, z: z++, ...(variant === undefined ? {} : { variant }) });
  o('table', 11, 9); o('chair', 11, 8.1, 0); o('chair', 11, 9.9, 180);
  o('table', 14.5, 9); o('chair', 14.5, 8.1, 0); o('chair', 14.5, 9.9, 180);
  o('table', 11.2, 11.6); o('chair', 10.2, 11.6, 270); o('chair', 12.2, 11.6, 90);
  o('bookshelf', 16.4, 11.8, 90); o('barrel', 9.6, 12.4, 0, 1, 0); o('barrel', 10.5, 12.45, 0, 1, 1); o('torch-stand', 9.6, 7.6);
  o('bed', 20, 9.4); o('chest', 18, 12.4); o('crate', 20.4, 12.4, 0, 1, 0);
  o('torch-stand', 11.7, 13.7); o('torch-stand', 14.3, 13.7);
  o('crate', 22, 10, 15, 1, 1); o('barrel', 22.2, 11.2, 0, 1, 0); o('crate', 21.9, 12.2, 0, 1, 0);
  o('well', 19.5, 15); o('campfire', 4, 10.4); o('statue', 15.5, 4.6);
  o('rock', 3, 11.2, 0, 0.7, 0); o('rock', 5.1, 9.6, 30, 0.6, 1);
  // A forest on the left with a clearing around the campfire, and a copse top right.
  const N = 8, cols = doc.width * N;
  const mask = new Uint8Array(cols * doc.height * N);
  for (let cy = 0; cy < doc.height * N; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = (cx + 0.5) / N, y = (cy + 0.5) / N;
    const left = x < 7.5 && y > 4.5 && Math.hypot(x - 4, y - 10.4) > 2.3;
    const right = x > 20.5 && y < 6.5;
    if (left || right) mask[cy * cols + cx] = 1;
  }
  const picks = [{ asset: 'starter:tree', more: true }, { asset: 'starter:bush', more: false }, { asset: 'starter:rock', more: false }];
  doc.scatter = [{ id: 'forest', preset: 'forest', picks, density: 1, sizeMin: 0.8, sizeMax: 1.25, seed: 7, mask }];
  doc.paths = [
    { id: 'river', points: P([[-1, 2.2], [6, 3.6], [12, 2.4], [18, 3.8], [25, 2.8]]), style: 'river', texture: 'starter:water', width: 3, edges: 0.5, bank: true },
    { id: 'road', points: P([[-1, 12.6], [5, 13], [9, 14.6], [13, 13.6]]), style: 'dirt-road', texture: 'starter:dirt', width: 2, edges: 0.5, bank: false },
    { id: 'trail', points: P([[13, 13.6], [17, 14.8], [25, 14.2]]), style: 'trail', texture: 'starter:dirt', width: 1, edges: 0.7, bank: false },
  ];
  doc.lights.push({ id: 'l1', pos: { x: 13, y: 10 }, radius: 5, color: '#ffd9a0', intensity: 1 });
  doc.lights.push({ id: 'l2', pos: { x: 19, y: 10.5 }, radius: 3, color: '#ffd9a0', intensity: 1 });
  doc.lights.push({ id: 'l3', pos: { x: 4, y: 10.4 }, radius: 4, color: '#ffb070', intensity: 1 });
  app.refresh();
  await app.renderer.settled();
  const r = await window.__export.prepareExport(app, { kind: 'image', ppg: 100, format: 'png' });
  let s = ''; for (let i = 0; i < r.data.length; i += 0x8000) s += String.fromCharCode(...r.data.subarray(i, i + 0x8000));
  return btoa(s);
});
writeFileSync(out + '/showcase-map.png', Buffer.from(b64, 'base64'));
await page.evaluate(async () => { await window.__app.renderer.settled(); });
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '/editor.png' });
await browser.close();
console.log('ok');
