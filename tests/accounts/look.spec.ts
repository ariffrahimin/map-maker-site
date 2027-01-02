// TEMPORARY: what becomes of Safari's drawing process while the editor is opened and reloaded.
import { execSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { chooseArt, dialog, myMaps, newProject, place, status } from './editing';
import { logIn, someone } from './people';

const run = (c: string) => { try { return execSync(c, { encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 26 }); } catch (e) { return String((e as { stdout?: string }).stdout ?? e); } };
const gpus = () => run("ps -axo pid,etime,rss,%cpu,comm | grep 'WebKit.GPU' | grep -v grep").trim().split('\n').map((l) => l.trim().split(/\s+/).slice(0, 4).join(' ')).join(' | ');
const soon = <T>(p: Promise<T>, ms = 8000) => Promise.race([p.catch((e: Error) => e.message.slice(0, 150)), new Promise<string>((ok) => setTimeout(() => ok('HANGS'), ms))]);
const probe = (page: Page) => soon(page.evaluate(() => ['webgl', 'webgl2'].map((k) => { const g = document.createElement('canvas').getContext(k) as WebGLRenderingContext | null; return !g ? 'none' : g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT) ? 'ok' : 'LOST'; }).join('+')));

for (let n = 0; n < 45; n++) test(`reloads ${n}`, async ({ page, browser }) => {
  test.setTimeout(150_000);
  const t0 = Date.now(), say = (s: string) => console.log(`\n@@ ${n} ${Date.now() - t0} ${s}`);
  const watch = (p: Page, who: string) => p.addInitScript((who) => {
    const make = HTMLCanvasElement.prototype.getContext as any, all: string[] = ((window as any).__all = []);
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...more: unknown[]) {
      const t = performance.now(), g = make.call(this, kind, ...more);
      if (kind.startsWith('webgl')) { all.push(`${Math.round(t)}+${Math.round(performance.now() - t)} ${kind} ${!g ? 'none' : g.isContextLost() ? 'LOST' : 'ok'}`); this.addEventListener('webglcontextlost', (e: any) => all.push(`${Math.round(performance.now())} lost: ${who} ${kind} "${e.statusMessage}"`)); }
      return g;
    } as any;
    const w = window as any, waits: Map<number, string> = (w.__waits = new Map()); let id = 0;
    const note = (what: string) => { const n = ++id; waits.set(n, `${Math.round(performance.now())} ${what}`); return () => waits.delete(n); };
    const promised = (on: any, name: string, say: (a: any[]) => string) => { const was = on[name]; on[name] = function (...a: any[]) { const done = note(say(a)); const r = was.apply(this, a); Promise.resolve(r).then(done, done); return r; }; };
    promised(window, 'fetch', (a) => `fetch ${a[0]?.url ?? a[0]}`);
    promised(window, 'createImageBitmap', () => 'createImageBitmap');
    promised(HTMLImageElement.prototype, 'decode', () => 'decode');
    promised(LockManager.prototype, 'request', (a) => `lock ${a[0]} ${JSON.stringify(a[1])?.slice(0, 60)}`);
    for (const k of ['arrayBuffer', 'blob', 'json', 'text']) promised(Response.prototype, k, () => `body ${k}`);
    if ((window as any).FontFace) promised(FontFace.prototype, 'load', () => 'font');
    const idb = (on: any, name: string) => { const was = on[name]; on[name] = function (...a: any[]) { const r = was.apply(this, a), done = note(`idb ${name} ${String(a[0]).slice(0, 40)}`); r.addEventListener('success', done); r.addEventListener('error', done); r.addEventListener('blocked', () => note('idb BLOCKED')); return r; }; };
    idb(IDBFactory.prototype, 'open'); for (const k of ['get', 'getAll', 'getAllKeys', 'put', 'delete']) idb(IDBObjectStore.prototype, k);
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')!;
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { const done = note(`img ${String(v).slice(0, 90)}`); this.addEventListener('load', done); this.addEventListener('error', done); src.set!.call(this, v); } });
    w.__frames = 0; const tick = () => { w.__frames++; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    w.__errors = []; addEventListener('error', (e) => w.__errors.push((e as ErrorEvent).message)); addEventListener('unhandledrejection', (e: any) => w.__errors.push(String(e.reason)));
  }, who);
  const open = new Map<Page, Map<object, string>>();
  const net = (p: Page) => { const m = new Map<object, string>(); open.set(p, m); p.on('framenavigated', () => undefined); p.on('request', (r) => m.set(r, `${Date.now() - t0} ${r.method()} ${r.url().slice(0, 90)}`)); p.on('requestfinished', (r) => m.delete(r)); p.on('requestfailed', (r) => m.delete(r)); p.on('pageerror', (e) => say(`pageerror ${e.message.slice(0, 200)}`)); };
  net(page); await watch(page, 'page');
  const name = someone();
  await logIn(page, name);
  await expect(myMaps(page)).toBeVisible({ timeout: 20_000 });
  await newProject(page, 'Glade');
  await chooseArt(page, 'owl');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await dialog(page).getByRole('button', { name: 'OK' }).click();
  await place(page, 'starter:barrel', 0, 0);
  await page.keyboard.press('ControlOrMeta+s');
  await expect(status(page)).toHaveText('Saved');
  const there = await (await browser.newContext()).newPage();
  net(there); await watch(there, 'there');
  await logIn(there, name);
  say(`before ${gpus()}`);
  for (let r = 0; r < 4; r++) {
    for (const [who, p] of [['page', page], ['there', there]] as const) {
      await soon(p.reload(), 20_000);
      const ok = await Promise.race([myMaps(p).waitFor({ timeout: 20_000 }).then(() => 'maps', () => 'nothing'), p.locator('.gate').waitFor({ timeout: 20_000 }).then(() => 'GATE', () => 'nothing')]);
      if (ok === 'maps') continue;
      say(`BAD ${who} ${r}: ${ok}; ${gpus()}`);
      say(`contexts ${JSON.stringify(await soon(p.evaluate(() => (window as any).__all)))}`);
      say(`here ${await probe(p)}; the other ${await probe(p === page ? there : page)}; other's ${JSON.stringify(await soon((p === page ? there : page).evaluate(() => (window as any).__all)))}`);
      say(`state ${JSON.stringify(await soon(p.evaluate(() => { const w = window as any; return { now: Math.round(performance.now()), ready: document.readyState, frames: w.__frames, errors: w.__errors, waits: [...w.__waits.values()].slice(-12), text: document.body.innerText.slice(0, 300), html: document.getElementById('app')?.innerHTML.slice(0, 200) }; })))}`);
      say(`net ${JSON.stringify([...open.get(p)!.values()].slice(-10))}`);
      const fresh = await browser.newPage(); say(`a new window ${await probe(fresh)}`); await fresh.close();
      await new Promise((ok) => setTimeout(ok, 10_000));
      say(`10 s later ${await probe(p)}; ${gpus()} ${JSON.stringify(await soon(p.evaluate(() => ({ frames: (window as any).__frames, seen: document.visibilityState, maps: document.querySelector('.start-screen')?.getBoundingClientRect().width ?? null }))))}`);
      say(`screenshot ${typeof await soon(p.screenshot())}`);
      await soon(p.reload(), 20_000); say(`after another reload ${await probe(p)}`);
      console.log(run('ls -t ~/Library/Logs/DiagnosticReports /Library/Logs/DiagnosticReports 2>/dev/null | grep gpuRestart | head -12').split('\n').map((l) => `@@crash ${l}`).join('\n'));
      await there.context().close();
      throw new Error('bad');
    }
  }
  say(`fine ${gpus()}`);
  await there.context().close();
});
