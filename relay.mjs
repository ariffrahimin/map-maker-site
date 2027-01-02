// TEMPORARY: the test site as somebody who is logged in already, over http: Safari keeps no secure cookie there.
import { createServer, request } from 'node:http';
const SITE = 'http://localhost:4175';
export async function relay(port) {
  const jar = new Map(), cookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const go = async (url) => {
    const r = await fetch(url, { redirect: 'manual', headers: url.startsWith(SITE) ? { cookie: cookies() } : {} });
    for (const c of r.headers.getSetCookie()) { const [k, ...v] = c.split(';')[0].split('='); jar.set(k, v.join('=')); }
    return r;
  };
  const ask = new URL((await go(`${SITE}/api/login/google?to=editor`)).headers.get('location')), q = ask.searchParams;
  const chosen = await go(`${ask.origin}/google/choose?${new URLSearchParams({ redirect_uri: q.get('redirect_uri'), state: q.get('state'), code_challenge: q.get('code_challenge'), name: 'Mira real', go: 'yes' })}`);
  await go(chosen.headers.get('location'));
  return new Promise((ok) => { const s = createServer((req, res) => {
    const headers = { ...req.headers, host: 'localhost:4175', cookie: cookies() };
    if (headers.origin) headers.origin = SITE; delete headers.referer;
    const up = request(SITE + req.url, { method: req.method, headers }, (r) => { const h = { ...r.headers }; delete h['set-cookie']; if (h.location) h.location = h.location.replace(SITE, `http://localhost:${port}`); res.writeHead(r.statusCode, h); r.pipe(res); });
    up.on('error', () => res.destroy()); req.pipe(up);
  }).listen(port, () => ok(s)); });
}
