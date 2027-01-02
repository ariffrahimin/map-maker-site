// TEMPORARY: what Firefox draws with on this machine, and how long the editor keeps the page busy there.
import { spawn } from 'node:child_process';
import { firefox, webkit, chromium } from '@playwright/test';
const [which = 'firefox', prefs = '{}', headed] = process.argv.slice(2), SITE = 'http://localhost:4175';
const site = spawn('npm', ['run', 'serve:accounts'], { stdio: 'ignore' });
for (let i = 0; i < 90; i++) { await new Promise((ok) => setTimeout(ok, 1000)); if (await fetch(SITE + '/login/').then((r) => r.ok, () => false)) break; }
const { relay } = await import('./relay.mjs'); await relay(4180);
const b = await { firefox, webkit, chromium }[which].launch({ headless: !headed, ...(which === 'firefox' ? { firefoxUserPrefs: JSON.parse(prefs) } : {}) });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { if (/webgl|gpu|context/i.test(m.text())) console.log('@@ says', m.text().slice(0, 200)); });
await p.addInitScript((each) => {
  const w = window; w.__slow = []; w.__sum = {}; w.__src = {};
  for (const [api, C] of [['gl1', WebGLRenderingContext.prototype], ['gl2', WebGL2RenderingContext.prototype]]) {
    const src = new WeakMap(), by = new WeakMap(), tag = (f) => { const t = f.includes('edgeNoise') ? 'ground' : f.includes('uTextures') ? 'batch' : f.includes('uCells') || /cave/i.test(f) ? 'cave' : 'other' + f.length; w.__src[t] = f.slice(0, 3500); return t; };
    let now = 'none'; const finish = C.finish, err = C.getError, ready = C.getProgramParameter;
    for (const k of Object.getOwnPropertyNames(C)) {
      const d = Object.getOwnPropertyDescriptor(C, k); if (typeof d.value !== 'function') continue;
      const heavy = /^(draw|link|compile|texImage|texSub|generate|clear$|bufferData|renderbufferStorage|blit|readPixels|getExtension|getParameter)/.test(k);
      d.value = new Proxy(d.value, { apply(f, on, a) {
        if (k === 'shaderSource') src.set(a[0], a[1]);
        if (k === 'attachShader' && a[1]) { const t = src.get(a[1]) ?? ''; if (/finalColor|gl_FragColor|FragColor|out vec4/.test(t)) by.set(a[0], tag(t)); }
        if (k === 'useProgram') now = a[0] ? by.get(a[0]) ?? '?' : 'none';
        const t = performance.now(), r = Reflect.apply(f, on, a);
        if (each && heavy) { if (k === 'linkProgram') ready.call(on, a[0], on.LINK_STATUS); finish.call(on); err.call(on); }
        const ms = performance.now() - t, s = (w.__sum[k] ??= [0, 0]); s[0]++; s[1] += ms;
        if (ms > 60) w.__slow.push(`${Math.round(t)} ${api} ${k} ${Math.round(ms)}ms ${/^(link|attach|getProg)/.test(k) ? by.get(a[0]) ?? '' : /^draw/.test(k) ? now + ' ' + a.slice(1, 2) : a.filter((x) => typeof x === 'number').join(',').slice(0, 60)} ${on.canvas.width}x${on.canvas.height}`);
        return r; } });
      Object.defineProperty(C, k, d);
    }
  }
  w.__gaps = []; let last = performance.now(); setInterval(() => { const n = performance.now(); if (n - last > 300) w.__gaps.push(`${Math.round(last)}+${Math.round(n - last)}`); last = n; }, 50);
  w.__n = 0; const f = () => { w.__n++; requestAnimationFrame(f); }; requestAnimationFrame(f);
}, process.env.EACH_STEP === '1');
const soon = (q, ms = 60000) => Promise.race([q.catch((e) => 'ERROR ' + e.message.slice(0, 150)), new Promise((ok) => setTimeout(() => ok('HANGS'), ms))]);
const tell = async (what, since) => console.log(`@@ ${what} took ${Date.now() - since} ms`, JSON.stringify(await soon(p.evaluate(() => { const r = { now: Math.round(performance.now()), frames: window.__n, slow: window.__slow.splice(0).slice(0, 30), gaps: window.__gaps.splice(0).slice(0, 14), sum: Object.entries(window.__sum).sort((a, b) => b[1][1] - a[1][1]).slice(0, 5).map(([k, v]) => `${k} ${v[0]}x ${Math.round(v[1])}ms`) }; window.__sum = {}; return r; }))));
let t = Date.now(); await soon(p.goto('http://localhost:4180/editor/')); console.log('@@ My maps', await soon(p.locator('.start-screen').waitFor({ timeout: 60000 }).then(() => 'there'))); await tell('start', t);
console.log('@@ with', JSON.stringify(await soon(p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'none'; const i = g.getExtension('WEBGL_debug_renderer_info'); return [g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER), g.getParameter(i ? i.UNMASKED_VENDOR_WEBGL : g.VENDOR)]; }))));
t = Date.now(); const made = async () => {
  await p.locator('.start-screen').getByRole('button', { name: 'New project' }).click();
  const box = p.locator('dialog[open]'); await box.locator('input').first().fill('Slow'); await p.keyboard.press('Enter'); await box.locator('label.template-card').first().click(); await box.locator('button.primary').click(); await p.locator('.start-screen').waitFor({ state: 'hidden', timeout: 40000 }); return 'open';
};
console.log('@@ new project', await soon(made())); await new Promise((ok) => setTimeout(ok, 5000)); await tell('new project', t);
t = Date.now(); console.log('@@ click', await soon(p.locator('aside.library .asset-tile[data-asset="starter:barrel"]').click({ timeout: 50000 }).then(() => 'works'))); await p.mouse.click(500, 300).catch(() => {}); await new Promise((ok) => setTimeout(ok, 3000)); await tell('place', t);
t = Date.now(); await new Promise((ok) => setTimeout(ok, 5000)); await tell('rest', t);
await b.close(); site.kill('SIGTERM'); await new Promise((ok) => setTimeout(ok, 1500)); process.exit();
