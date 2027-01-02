// TEMPORARY: how long each of the editor's drawing programs takes to get ready.
import { readFileSync } from 'node:fs';
import * as pw from '@playwright/test';
const [which, order] = process.argv.slice(2), all = JSON.parse(readFileSync('shaders.json', 'utf8')); if (order === 'back') all.reverse();
const b = await pw[which].launch();
for (const round of [1, 2]) for (const [name, v, f] of all) {
  const p = await b.newPage(); await p.goto('about:blank');
  const r = await Promise.race([p.evaluate(([v, f]) => {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'none';
    const px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.clear(gl.COLOR_BUFFER_BIT); read();
    const t0 = performance.now(), P = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(P, sh); }
    gl.linkProgram(P); const ok = gl.getProgramParameter(P, gl.LINK_STATUS), t1 = performance.now();
    gl.useProgram(P); gl.drawArrays(gl.TRIANGLES, 0, 3); read(); const t2 = performance.now();
    return { ok, ready: Math.round(t1 - t0), draw: Math.round(t2 - t1) };
  }, [v, f]), new Promise((ok) => setTimeout(() => ok('over 60 s'), 60000))]);
  console.log(`@@ ${round} ${name.padEnd(20)} ${JSON.stringify(r)}`); await p.close();
}
await b.close();
