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
  }, who);
  await watch(page, 'page');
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
  await watch(there, 'there');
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
      const fresh = await browser.newPage(); say(`a new window ${await probe(fresh)}`); await fresh.close();
      await new Promise((ok) => setTimeout(ok, 10_000));
      say(`10 s later ${await probe(p)}; ${gpus()}`);
      await soon(p.reload(), 20_000); say(`after another reload ${await probe(p)}`);
      const log = run(`log show --last 90s --style compact --predicate 'process CONTAINS "WebKit" OR process CONTAINS "Playwright" OR eventMessage CONTAINS "WebKit.GPU"' | grep -iE "gpu|lost|metal|webgl|exceed|memory|jetsam|terminat|crash|fail|unresponsive|limit" | grep -viE "sandbox|coreaudio|font" | cut -c1-260 | sort -u -k4 | tail -70`);
      console.log(log.split('\n').map((l) => `@@log ${n} ${l}`).join('\n'));
      console.log(run('ls -t ~/Library/Logs/DiagnosticReports /Library/Logs/DiagnosticReports 2>/dev/null | head -12').split('\n').map((l) => `@@crash ${l}`).join('\n'));
      await there.context().close();
      throw new Error('bad');
    }
  }
  say(`fine ${gpus()}`);
  await there.context().close();
});
