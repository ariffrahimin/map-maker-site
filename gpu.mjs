// TEMPORARY: does Firefox draw with the graphics card here, and what does one frame of each drawing program cost?
import { readFileSync } from 'node:fs';
import { firefox } from '@playwright/test';
const all = JSON.parse(readFileSync('shaders.json', 'utf8')).filter(([n]) => !n.startsWith('batch'));
const b = await firefox.launch({ headless: process.argv[2] !== 'headed', firefoxUserPrefs: { 'webgl.sanitize-unmasked-renderer': false, 'webgl.enable-renderer-query': true } });
const p = await b.newPage(); await p.goto('about:blank');
console.log('@@ with', await p.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const i = g.getExtension('WEBGL_debug_renderer_info'); return [g.getParameter(g.RENDERER), i && g.getParameter(i.UNMASKED_RENDERER_WEBGL), g.getParameter(g.VERSION)].join(' | '); }));
const V = `#version 300 es
out vec2 vUV; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUV = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const plain = ['plain colour', V, `#version 300 es
precision highp float; in vec2 vUV; out vec4 c; void main(){ c = vec4(vUV, 0.5, 1.0); }`];
const sums = ['plain sums', V, `#version 300 es
precision highp float; in vec2 vUV; out vec4 c; void main(){ float s = 0.0; for (int i = 0; i < 200; i++) s += sin(vUV.x * float(i)) * cos(vUV.y + s); c = vec4(s, vUV, 1.0); }`];
for (const [name, , f] of [plain, sums, ...all]) {
  const q = await b.newPage(); await q.goto('about:blank');
  const r = await q.evaluate(([v, f]) => {
    const c = document.createElement('canvas'); c.width = 636; c.height = 634; const gl = c.getContext('webgl2'), px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const P = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(P, sh); } gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return gl.getProgramInfoLog(P).slice(0, 120);
    gl.useProgram(P); const n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); let unit = 0;
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(P, i), at = gl.getUniformLocation(P, u.name);
      if (u.type === gl.SAMPLER_2D) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); const size = 64, d = new Uint8Array(size * size * 4).fill(u.name === 'uSolid' ? 1 : 120); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.uniform1i(at, unit++); }
      else if (u.type === gl.FLOAT) gl.uniform1f(at, u.name === 'uBorders' ? 1 : 0); else if (u.type === gl.FLOAT_VEC2) gl.uniform2f(at, u.name === 'uMapSize' ? 30 : 0, u.name === 'uMapSize' ? 30 : 0); else if (u.type === gl.FLOAT_VEC4) gl.uniform4f(at, 1, 1, 1, 1); }
    const took = []; for (let i = 0; i < 8; i++) { const t = performance.now(); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); read(); took.push(Math.round(performance.now() - t)); } return took.join(' ') + ' ms, error ' + gl.getError();
  }, [V, f]).catch((e) => 'ERROR ' + e.message.slice(0, 120));
  console.log(`@@ ${name.padEnd(20)} ${r}`); await q.close();
}
await b.close();
