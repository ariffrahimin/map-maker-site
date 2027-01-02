import { expect, test } from '@playwright/test';
import { artFolder, dialog, newProject } from './editing';
import { logIn, someone } from './people';

// Temporary: where does "Add art folder…" stop in Safari?
test.setTimeout(60_000);
for (let n = 0; n < 40; n++) test(`folder ${n}`, async ({ page }) => {
  const said: string[] = [];
  page.on('console', (m) => said.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => said.push(`! ${e.message}`));
  await logIn(page, someone());
  await newProject(page, 'Secret');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add art folder…' }).click();
  const c = await chooser, dir = await artFolder(page, 'owl');
  await c.setFiles(dir);
  const ok = await dialog(page).getByRole('button', { name: 'Add' }).waitFor({ timeout: 12_000 }).then(() => true, () => false);
  const state = async () => page.evaluate(async () => {
    const input = document.querySelector<HTMLInputElement>('input[type=file]');
    const read = new Promise<string>((done) => {
      const r = indexedDB.open('map-maker', 1);
      r.onerror = () => done('db error');
      r.onblocked = () => done('db blocked');
      r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').getAllKeys(); g.onsuccess = () => { r.result.close(); done(`db ${g.result.length}`); }; g.onerror = () => done('read error'); };
    });
    return { dialogs: [...document.querySelectorAll('dialog')].map((d) => d.textContent?.slice(0, 200)), input: input && [...(input.files ?? [])].map((f) => f.webkitRelativePath || f.name), db: await Promise.race([read, new Promise<string>((r) => setTimeout(() => r('db never answers'), 3000))]), focus: document.hasFocus(), visible: document.visibilityState };
  });
  if (!ok) console.log(`## ${n} STUCK`, JSON.stringify(await Promise.race([state(), new Promise((r) => setTimeout(() => r('the page never answers'), 8000))])), JSON.stringify(said));
  else {
    await dialog(page).getByRole('button', { name: 'Add' }).click({ timeout: 10_000 }).catch(async (e) => console.log(`## ${n} CLICK`, String(e).slice(0, 1500)));
  }
  expect(ok).toBe(true);
});
