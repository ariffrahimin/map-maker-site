// TEMPORARY: the real Safari, through its own driver: log in, then reload the editor in two windows over and over.
import { spawn, execSync } from 'node:child_process';
const AT = 'https://localhost:4175', seconds = Number(process.argv[2] ?? 300), D = 'http://localhost:4444';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const call = async (method, path, body) => {
  const r = await fetch(D + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
  const v = (await r.json()).value; if (!r.ok) throw new Error(`${path}: ${JSON.stringify(v).slice(0, 400)}`); return v;
};
const site = spawn('npm', ['run', 'serve:accounts'], { env: { ...process.env, HTTPS: '1' }, stdio: 'inherit' });
const driver = spawn('safaridriver', ['-p', '4444'], { stdio: 'inherit' });
for (let i = 0; ; i++) { if (i > 120) throw new Error('no server'); await sleep(1000); try { execSync(`curl -sfk ${AT}/login/ -o /dev/null`); await fetch(D + '/status'); break; } catch {} }
console.log('@@ real', execSync('defaults read /Applications/Safari.app/Contents/Info CFBundleShortVersionString; sw_vers -productVersion', { encoding: 'utf8' }).split('\n').join(' '));
const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } }), P = `/session/${sessionId}`;
const run = (script, ...args) => call('POST', `${P}/execute/sync`, { script, args });
const see = () => run(`const box = document.querySelector('.start-screen')?.getBoundingClientRect(), gate = document.querySelector('.gate');
  if (window.__n === undefined) { window.__n = 0; const t = () => { window.__n++; requestAnimationFrame(t); }; requestAnimationFrame(t); }
  return { maps: !!box && box.width > 100, gate: gate?.textContent ?? null, at: location.pathname, now: Math.round(performance.now()), n: window.__n, seen: document.visibilityState, text: document.body.innerText.slice(0, 160) };`);
const until = async (ms = 20_000) => { const t = Date.now(); let s; do { s = await see().catch((e) => ({ error: e.message.slice(0, 200) })); if (s.maps) return { ok: true, ms: Date.now() - t, s }; await sleep(200); } while (Date.now() - t < ms); return { ok: false, ms: Date.now() - t, s }; };
const find = async (xpath) => Object.values(await call('POST', `${P}/element`, { using: 'xpath', value: xpath }))[0];
try {
  await call('POST', `${P}/url`, { url: `${AT}/login/?to=editor` });
  await run(`[...document.querySelectorAll('a')].find((a) => a.textContent.includes('Continue with Google')).click()`); await sleep(2000);
  await call('POST', `${P}/element/${await find('//input[not(@type="hidden")]')}/value`, { text: 'Mira real' });
  await run(`document.querySelector('form button, button').click()`); await sleep(1500);
  const first = await until(); console.log('@@ real logged in', JSON.stringify(first));
  if (!first.ok) throw new Error('not in the editor');
  const one = await call('GET', `${P}/window`), two = (await call('POST', `${P}/window/new`, { type: 'window' })).handle;
  await call('POST', `${P}/window`, { handle: two }); await call('POST', `${P}/url`, { url: `${AT}/editor/` }); console.log('@@ real second window', JSON.stringify(await until()));
  const end = Date.now() + seconds * 1000; let good = 0, bad = 0, still = 0, longest = 0;
  for (let n = 0; Date.now() < end; n++) {
    await call('POST', `${P}/window`, { handle: n % 2 ? two : one });
    const t = Date.now(); await call('POST', `${P}/refresh`, {}).catch((e) => console.log(`@@ real refresh ${n}: ${e.message.slice(0, 200)}`));
    const r = await until(), all = Date.now() - t; longest = Math.max(longest, all);
    if (!r.ok) { bad++; console.log(`@@ real BAD ${n}`, JSON.stringify(r)); await sleep(10_000); console.log(`@@ real 10 s later`, JSON.stringify(await see().catch((e) => e.message))); continue; }
    good++;
    await sleep(300); const s = await see(); if (s.n <= (r.s.n ?? 0)) { await sleep(2000); const u = await see(); if (u.n <= r.s.n) { still++; console.log(`@@ real no frames ${n}`, JSON.stringify(u)); } }
  }
  console.log(`@@ real TALLY good ${good} bad ${bad} without frames ${still} longest ${longest} ms`);
  console.log('@@ real', execSync('ls /Library/Logs/DiagnosticReports | grep -c gpuRestart || true', { encoding: 'utf8' }).trim(), 'graphics restarts');
} catch (e) { console.log('@@ real FAILED', e.message, JSON.stringify(await see().catch((x) => x.message))); process.exitCode = 1; }
await call('DELETE', P).catch(() => {});
driver.kill(); site.kill('SIGTERM'); await sleep(1500); process.exit();
