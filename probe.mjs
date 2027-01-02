// TEMPORARY: a page without Map Maker that draws, reloaded many times.
import { createServer } from 'node:http';
import * as pw from '@playwright/test';
const [name, many = '150', seconds = '240'] = process.argv.slice(2);
const html = '<!doctype html><canvas id=c width=1280 height=720></canvas>';
const server = createServer((_, r) => r.setHeader('content-type', 'text/html').end(html)).listen(0);
const at = `http://localhost:${server.address().port}/`;
const prefs = name === 'firefox' && process.env.PREFS ? { firefoxUserPrefs: JSON.parse(process.env.PREFS) } : {};
const browser = await pw[name].launch({ headless: process.env.HEADED !== '1', ...prefs });
const ask = () => {
  const one = (kind, canvas, more) => {
    const t = performance.now(), gl = canvas.getContext(kind, more);
    if (!gl) return [kind, 'none'];
    const p = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    gl.clearColor(1, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return [kind, !p || gl.isContextLost() ? 'LOST' : px[0] === 255 ? 'ok' : 'WRONG ' + px, Math.round(performance.now() - t), info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)];
  };
  return [one('webgl', document.createElement('canvas')), one('webgl2', document.getElementById('c').width === 1280 && !window.__had ? (window.__had = document.getElementById('c')) : document.createElement('canvas'), { antialias: true, preserveDrawingBuffer: true, stencil: true })];
};
const soon = (p, ms = 12000) => Promise.race([p.catch((e) => 'ERROR ' + e.message.slice(0, 200)), new Promise((ok) => setTimeout(() => ok('HANGS'), ms))]);
const end = Date.now() + Number(seconds) * 1000, tally = {};
await Promise.all([0, 1].map(async (w) => {
  let page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.goto(at);
  for (let n = 0; n < Number(many) && Date.now() < end; n++) {
    let got = await soon(page.evaluate(ask));
    if (n === 0) console.log(w, JSON.stringify(got));
    const bad = (g) => typeof g === 'string' || g.some((x) => x[1] !== 'ok');
    const key = typeof got === 'string' ? got : got.map((x) => x[1]).join('+'); tally[key] = (tally[key] ?? 0) + 1;
    if (!bad(got)) { const ms = Math.max(...got.map((x) => x[2])); if (ms > 1000) console.log(`slow ${w}/${n} ${ms} ms`); }
    else {
      const t = Date.now(); let back = null;
      console.log(`BAD ${w}/${n} ${JSON.stringify(got)}`);
      while (got !== 'HANGS' && Date.now() - t < 20000) { await new Promise((ok) => setTimeout(ok, 500)); got = await soon(page.evaluate(ask)); if (!bad(got)) { back = Date.now() - t; break; } }
      console.log(`  ${w}/${n} works again in the same page: ${back === null ? 'not in 20 s' : back + ' ms'}`);
      if (name === 'firefox') break;
    }
    const r = await soon(page.reload(), 20000);
    if (r === 'HANGS') { console.log(`reload HANGS ${w}/${n}`); page = await (await browser.newContext()).newPage(); await page.goto(at); }
  }
}));
console.log('TALLY', name, JSON.stringify(tally));
await browser.close(); server.close();
