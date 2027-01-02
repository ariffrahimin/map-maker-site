import { execSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { artFolder, dialog, newProject } from './editing';
import { logIn, someone } from './people';

// Temporary: what freezes the page in Safari?
test.setTimeout(75_000);
const within = <T>(p: Promise<T>, ms: number) => Promise.race([p.then((v) => ({ v }), (e: Error) => ({ e: e.message.slice(0, 200) })), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
for (const kind of ['folder', 'idle']) for (let n = 0; n < 30; n++) test(`${kind} ${n}`, async ({ page }) => {
  const t0 = Date.now(), said: string[] = [], log = (s: string) => said.push(`${Date.now() - t0} ${s}`);
  page.on('console', (m) => log(m.text().slice(0, 200)));
  page.on('pageerror', (e) => log(`! ${e.message}`));
  page.on('crash', () => log('crash'));
  await logIn(page, someone());
  log('in');
  await newProject(page, 'Secret');
  log('project');
  const steps: [string, () => Promise<unknown>][] = [];
  if (kind === 'folder') {
    let dir = '';
    const chooser = page.waitForEvent('filechooser');
    steps.push(['click', () => page.getByRole('button', { name: 'Add art folder…' }).click()], ['art', async () => { dir = await artFolder(page, 'owl'); }], ['files', async () => (await chooser).setFiles(dir)],
      ['shown', () => dialog(page).getByRole('button', { name: 'Add' }).waitFor()], ['add', () => dialog(page).getByRole('button', { name: 'Add' }).click()], ['ok', () => dialog(page).getByRole('button', { name: 'OK' }).click()]);
  } else for (let i = 0; i < 12; i++) steps.push([`wait ${i}`, async () => { await page.waitForTimeout(500); await page.evaluate(() => new Promise((r) => requestAnimationFrame(r))); }]);
  for (const [name, go] of steps) {
    const got = await within(go(), 12_000);
    log(`${name} ${got === null ? 'HANGS' : 'e' in got ? got.e : 'ok'}`);
    if (got !== null && 'v' in got) continue;
    const alive = await within(page.evaluate(() => document.querySelectorAll('dialog').length), 3000);
    console.log(`\n@@ ${kind} ${n} alive ${JSON.stringify(alive)} ${JSON.stringify(said)}`);
    if (process.platform === 'darwin') {
      for (const line of execSync('ps -axo pid,pcpu,state,comm | grep -iE "webkit|playwright" | grep -v grep || true').toString().split('\n')) console.log(`@@ps ${line.trim().slice(0, 160)}`);
      for (const pid of execSync('pgrep -f "WebKit.(WebContent|GPU)" || true').toString().split('\n').filter(Boolean)) {
        const out = execSync(`sudo sample ${pid} 1 2>/dev/null || true`, { maxBuffer: 1e8 }).toString(), at = out.indexOf('Call graph:');
        console.log(out.slice(at, at + 9000).split('\n').slice(0, 70).map((l) => `@@${pid} ${l.slice(0, 190)}`).join('\n'));
      }
    }
    expect(name).toBe('no hang');
  }
});
