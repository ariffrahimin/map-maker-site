// Paints the site's example maps in Map Maker's test build and saves PNGs to the folder given as the
// first argument: one export per map (<id>.png, 100 px per square) and the editor (editor.png, 1440 x 900,
// with the first map open). Every map is made with the app's own art and tools, nothing painted by hand.
// Run from a checkout of roll20-map-maker (it uses that repo's Playwright), with its test preview running:
//   npx vite build --mode test && npx vite preview --mode test --port 4173 &
//   cp <this file> tools/_showcase.mjs && node tools/_showcase.mjs <out dir> && rm tools/_showcase.mjs
// The site's images are those PNGs as WebP (see the README): maps 1680 px wide at quality 82, the editor at 85.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2];
const only = process.argv[3]?.split(',');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:4173/');
await page.waitForFunction(() => window.__app?.ready && window.__shell);
await page.evaluate(() => window.__shell.actions.startBlank());
await page.locator('section.start-screen').waitFor({ state: 'hidden' });
// Name the project as a tester would, from the map switcher.
await page.evaluate(() => { void window.__shell.actions.renameProject(); });
await page.locator('dialog[open] input').fill('Millbrook');
await page.keyboard.press('Enter');
await page.locator('dialog[open]').waitFor({ state: 'detached' });

/** Helpers made available inside the page for every map. */
const helpers = () => {
  const app = window.__app;
  const P = (pts) => pts.map(([x, y]) => ({ x, y }));
  let n = 0;
  const id = (p) => `${p}${n++}`;
  const h = {
    app, P,
    map(name, width, height, base) {
      const doc = window.__mapDoc.createMap({ name, width, height, baseTexture: 'starter:' + base });
      app.setDoc(doc);
      return doc;
    },
    /** Paints squares x0..x1-1, y0..y1-1 of the base layer with a starter texture. */
    paint(x0, y0, x1, y1, texture) {
      const g = app.doc.layers[0].ground;
      let slot = g.slots.indexOf('starter:' + texture);
      if (slot < 0) { slot = g.slots.indexOf(null); g.slots[slot] = 'starter:' + texture; }
      const mw = app.doc.width * 16;
      for (let my = y0 * 16; my < y1 * 16; my++) for (let mx = x0 * 16; mx < x1 * 16; mx++) {
        const i = (my * mw + mx) * 4;
        for (const w of g.weights) w[i] = w[i + 1] = w[i + 2] = w[i + 3] = 0;
        g.weights[slot >> 2][i + (slot & 3)] = 255;
      }
      app.markGroundDirty();
    },
    /** A room over squares x0..x1, y0..y1 (inclusive) with the Rooms tool, as a tester would draw it. */
    room(x0, y0, x1, y1, { floor = 'flagstone', style = 'masonry', thickness = 'standard', roof = null } = {}) {
      const t = app.tools.room;
      t.floor = floor && 'starter:' + floor;
      t.look = { style, thickness };
      t.roof = roof;
      const sq = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) sq.push({ x, y });
      t.apply(sq, 'add');
    },
    /** Turns the wall under (x, y) into a door or window with the Walls tool. */
    opening(kind, x, y) {
      const t = app.tools.wall;
      t.kind = kind;
      t.convertSegment({ x, y });
      t.kind = 'wall';
    },
    wall(pts, style = 'masonry', thickness = 'standard') {
      app.doc.walls.push({ id: id('w'), points: P(pts), kinds: new Array(pts.length - 1).fill('wall'), style, thickness });
    },
    obj(asset, x, y, rotation = 0, scale = 1, variant) {
      app.doc.objects.push({ id: id('o'), asset: 'starter:' + asset, pos: { x, y }, rotation, scale, flipX: false, z: app.doc.objects.length, ...(variant === undefined ? {} : { variant }) });
    },
    light(x, y, radius, color = '#ffd9a0') {
      app.doc.lights.push({ id: id('l'), pos: { x, y }, radius, color, intensity: 1 });
    },
    /** A scatter area over the squares where inside(x, y) holds (x, y at 1/8-square cell centres). */
    scatter(preset, picks, inside, { density = 1, sizeMin = 0.8, sizeMax = 1.25, seed = 7 } = {}) {
      const N = 8, cols = app.doc.width * N;
      const mask = new Uint8Array(cols * app.doc.height * N);
      for (let cy = 0; cy < app.doc.height * N; cy++) for (let cx = 0; cx < cols; cx++) if (inside((cx + 0.5) / N, (cy + 0.5) / N)) mask[cy * cols + cx] = 1;
      (app.doc.scatter ??= []).push({ id: id('s'), preset, picks: picks.map(([a, more]) => ({ asset: 'starter:' + a, more })), density, sizeMin, sizeMax, seed, mask });
    },
    path(style, texture, width, pts, { edges = 0.5, bank = false } = {}) {
      (app.doc.paths ??= []).push({ id: id('p'), points: P(pts), style, texture: 'starter:' + texture, width, edges, bank });
    },
  };
  return h;
};

const MAPS = {
  /** A village on a river: the buildings, two rooms with roofs, a windmill and a forest edge. */
  village: async () => {
    const h = window.__h;
    h.map('Millbrook', 32, 22, 'grass');
    h.paint(0, 0, 32, 2, 'grass');
    h.path('river', 'water', 3, [[-1, 2.6], [8, 3.8], [16, 2.4], [24, 3.6], [33, 2.6]], { bank: true });
    h.path('cobblestone-road', 'cobblestone', 2, [[-1, 12.4], [9, 12.9], [20, 12.2], [33, 12.6]], { edges: 0.3 });
    h.path('trail', 'dirt', 1, [[16.5, 12.6], [17.2, 16], [16.4, 22.5]], { edges: 0.7 });
    h.obj('house', 5.5, 8.2, 90);
    h.room(11, 6, 15, 10, { floor: 'wood-planks', style: 'wood', roof: 'thatch' });
    h.obj('cottage', 19.5, 8.4, 0);
    h.room(23, 6, 26, 9, { floor: 'flagstone', style: 'masonry', roof: 'slate' });
    h.obj('well', 21.9, 10.6);
    h.obj('tavern', 8.5, 17.8, 90);
    h.obj('barn', 22.2, 17.7, 90);
    h.obj('windmill', 29.2, 18.2); h.obj('windmill-sails', 29.2, 18.2);
    h.obj('crate', 14.8, 15.2, 0, 1, 0); h.obj('barrel', 15.1, 16.2, 0, 1, 0); h.obj('barrel', 14.6, 17.1, 0, 1, 1);
    h.obj('crate', 26.4, 14.9, 20, 1, 1);
    h.scatter('forest', [['tree', true], ['bush', false], ['rock', false]], (x, y) => (x > 28.2 && y > 4.8 && y < 11.2) || (x < 2.2 && y > 14));
    h.scatter('custom', [['bush', true], ['rock', false]], (x, y) => y > 4.6 && y < 5.6 && x < 10, { density: 0.5, seed: 3 });
  },

  /** A walled keep: battlements between towers, a gatehouse, and a flat-roofed hall built from rooms. */
  castle: async () => {
    const h = window.__h;
    h.map('Greywatch Keep', 32, 22, 'grass');
    h.paint(6, 4, 26, 18, 'cobblestone');
    h.path('dirt-road', 'dirt', 2, [[16, 23], [16.4, 20.5], [16, 18]]);
    h.wall([[9, 4], [23, 4]], 'battlement', 'thick');
    h.wall([[6, 7], [6, 15]], 'battlement', 'thick');
    h.wall([[26, 7], [26, 15]], 'battlement', 'thick');
    h.wall([[9, 18], [12, 18]], 'battlement', 'thick');
    h.wall([[20, 18], [23, 18]], 'battlement', 'thick');
    h.obj('round-tower', 6, 4); h.obj('round-tower', 26, 4);
    h.obj('square-tower', 6, 18); h.obj('square-tower', 26, 18);
    h.obj('gatehouse', 16, 18.6);
    h.room(10, 6, 19, 10, { floor: 'flagstone', style: 'masonry', thickness: 'thick', roof: 'flat' });
    h.room(21, 11, 24, 14, { floor: 'wood-planks', style: 'wood', roof: 'wood' });
    h.obj('well', 9, 13.5); h.obj('statue', 16, 13.2);
    h.obj('crate', 8.2, 15.6, 0, 1, 0); h.obj('crate', 9.2, 15.9, 15, 1, 1); h.obj('barrel', 8.1, 16.6, 0, 1, 0);
    h.obj('barrel', 20.4, 15.8, 0, 1, 1); h.obj('torch-stand', 13.6, 16.6); h.obj('torch-stand', 18.4, 16.6);
    h.scatter('forest', [['tree', true], ['bush', false], ['rock', false]], (x, y) => x < 2.6 || x > 29.4 || (y < 1.1 && x > 9.5 && x < 22.5) || (y > 20 && (x < 11 || x > 21)));
  },

  /** The inn from the first build, now with stone and timber walls, shown inside (no roof). */
  inn: async () => {
    const h = window.__h;
    h.map('The Crossing Inn', 24, 16, 'grass');
    h.room(9, 7, 16, 12, { floor: 'flagstone', style: 'masonry' });
    h.room(17, 8, 20, 12, { floor: 'wood-planks', style: 'wood' });
    h.opening('window', 12.5, 7); h.opening('door', 17, 10.5); h.opening('door', 13, 13); h.opening('window', 19.5, 8);
    for (const [x, y] of [[11.5, 9], [14.5, 9]]) {
      h.obj('table', x, y);
      for (const dx of [-0.5, 0.5]) { h.obj('chair', x + dx, y - 0.95, 0, 0.8); h.obj('chair', x + dx, y + 0.95, 180, 0.8); }
    }
    h.obj('table', 12, 11.8, 0); h.obj('chair', 10.6, 11.8, 270, 0.8); h.obj('chair', 13.4, 11.8, 90, 0.8);
    h.obj('bookshelf', 16.2, 11.6, 90); h.obj('barrel', 9.7, 12.4, 0, 1, 0); h.obj('barrel', 10.6, 12.45, 0, 1, 1); h.obj('torch-stand', 9.7, 7.7);
    h.obj('bed', 19.9, 9.4); h.obj('chest', 18, 12.4); h.obj('crate', 20.3, 12.4, 0, 1, 0);
    h.obj('torch-stand', 11.7, 13.7); h.obj('torch-stand', 14.3, 13.7);
    h.obj('crate', 22, 10, 15, 1, 1); h.obj('barrel', 22.2, 11.2, 0, 1, 0); h.obj('crate', 21.9, 12.2, 0, 1, 0);
    h.obj('well', 19.5, 15); h.obj('campfire', 4, 10.4); h.obj('statue', 15.5, 5.4);
    h.obj('rock', 3, 11.2, 0, 0.7, 0); h.obj('rock', 5.1, 9.6, 30, 0.6, 1);
    h.scatter('forest', [['tree', true], ['bush', false], ['rock', false]], (x, y) => (x < 7.5 && y > 4.5 && Math.hypot(x - 4, y - 10.4) > 2.3) || (x > 21.5 && y < 6.5));
    h.path('river', 'water', 3, [[-1, 2.2], [6, 3.6], [12, 2.4], [18, 3.8], [25, 2.8]], { bank: true });
    h.path('dirt-road', 'dirt', 2, [[-1, 12.6], [5, 13], [9, 14.6], [13, 13.6]]);
    h.path('trail', 'dirt', 1, [[13, 13.6], [17, 14.8], [25, 14.2]], { edges: 0.7 });
    h.light(13, 10, 5); h.light(19, 10.5, 3); h.light(4, 10.4, 4, '#ffb070');
  },

  /** A cave with worked chambers: rough stone walls, a stream, torches. */
  cave: async () => {
    const h = window.__h;
    h.map('The Under-Hollow', 26, 16, 'cave-rock');
    h.path('stream', 'water', 1, [[13, 17], [16, 13.5], [20, 12.8], [27, 14]], { bank: true });
    const rough = { floor: 'flagstone', style: 'rough', thickness: 'thick' };
    h.room(2, 2, 8, 7, rough);
    h.room(9, 4, 14, 5, rough);
    h.room(15, 2, 23, 9, rough);
    h.room(5, 8, 6, 9, rough);
    h.room(3, 10, 9, 13, rough);
    h.opening('door', 15, 4.5); h.opening('door', 5.5, 10);
    h.obj('statue', 19, 3.2); h.obj('chest', 22.2, 8.3); h.obj('chest', 16, 8.3, 0, 1);
    h.obj('torch-stand', 15.7, 2.7); h.obj('torch-stand', 22.3, 2.7); h.obj('torch-stand', 2.7, 2.7);
    h.obj('table', 5, 4.5); h.obj('chair', 5, 3.6, 0); h.obj('bookshelf', 7.5, 3.1, 90); h.obj('bed', 3, 6.2);
    h.obj('barrel', 4, 12.5, 0, 1, 0); h.obj('barrel', 4.9, 12.6, 0, 1, 1); h.obj('crate', 8, 12.3, 10, 1, 0); h.obj('campfire', 6.5, 11.6);
    h.light(19, 5.5, 5, '#ffc98a'); h.light(5, 4.5, 4, '#ffc98a'); h.light(6.5, 11.6, 3.5, '#ffb070');
    h.scatter('custom', [['rock', true]], (x, y) => (x > 9.5 && x < 14 && (y < 3.2 || (y > 7 && y < 10))) || (x > 24 && y < 10), { density: 0.55, sizeMin: 0.6, sizeMax: 1.1, seed: 11 });
  },
};

for (const [name, build] of Object.entries(MAPS)) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(`window.__h = (${helpers})(); 0`);
  await page.evaluate(`(${build})()`);
  const b64 = await page.evaluate(async () => {
    const app = window.__app;
    app.refresh();
    await app.renderer.settled();
    const r = await window.__export.prepareExport(app, { kind: 'image', ppg: 100, format: 'png' });
    let s = ''; for (let i = 0; i < r.data.length; i += 0x8000) s += String.fromCharCode(...r.data.subarray(i, i + 0x8000));
    return btoa(s);
  });
  writeFileSync(`${out}/${name}.png`, Buffer.from(b64, 'base64'));
  console.log('map', name);
}

// The editor with the village open, zoomed to fit, in the light look.
if (!only || only.includes('editor')) {
  await page.evaluate(`window.__h = (${helpers})(); 0`);
  await page.evaluate(`(${MAPS.village})()`);
  await page.evaluate(async () => { const app = window.__app; app.refresh(); await app.renderer.settled(); });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/editor.png' });
  console.log('editor');
}
await browser.close();
