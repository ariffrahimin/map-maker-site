import { devices, webkit } from '@playwright/test';

const b = await webkit.launch();
for (const colorScheme of ['light', 'dark']) {
  const p = await (await b.newContext({ ...devices['iPhone 15'], colorScheme })).newPage();
  p.on('console', (m) => console.log('console', m.type(), m.text().slice(0, 400)));
  p.on('pageerror', (e) => console.log('pageerror', e.message, (e.stack ?? '').slice(0, 600)));
  p.on('requestfailed', (r) => console.log('failed', r.url(), r.failure()?.errorText));
  await p.goto(process.argv[2]);
  await p.waitForTimeout(4000);
  console.log(colorScheme, JSON.stringify(await p.evaluate(() => ({ url: location.href, html: document.body.innerHTML.slice(0, 500), boxes: [...document.querySelectorAll('#app, .gate, .gate > *')].map((e) => { const r = e.getBoundingClientRect(); return [e.tagName, r.left, r.top, r.width, r.height].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(' '); }) }))));
  console.log('@@PICTURE webkit-' + colorScheme + '\n' + (await p.screenshot({ type: 'jpeg', quality: 50, scale: 'css' })).toString('base64').replace(/.{200}/g, '$&\n') + '\n@@END');
}
await b.close();
