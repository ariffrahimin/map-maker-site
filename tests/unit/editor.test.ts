import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import editor from '../../content/editor.json';
import { buildEditors, checkEditor, versionOf } from '../../tools/build-editor.mjs';
import { world } from './my';

const A = 'a'.repeat(40), B = 'b'.repeat(40);

it('names two different commits, or one', () => {
  expect(checkEditor(editor)).toEqual(editor);
  expect(checkEditor({ now: A, before: null })).toEqual({ now: A, before: null });
  expect(checkEditor({ now: A, before: B })).toEqual({ now: A, before: B });
  for (const wrong of [{}, { now: 'main', before: null }, { now: A.slice(1), before: null }, { now: A }, { now: A, before: A }, { now: A, before: 'v0.15.0' }, { now: A, before: `${A.slice(0, 10)}${B.slice(10)}` }])
    expect(() => checkEditor(wrong), JSON.stringify(wrong)).toThrow('content/editor.json');
});

it('tells every window the version', async () => {
  const w = await world(), version = versionOf(editor.now), mira = await w.join('mira');
  const answers = [await w.call('/api/my/account'), await mira('/api/my/account'), await mira(`/api/my/projects/${crypto.randomUUID()}`)];
  expect(answers.map((r) => [r.status, r.headers.get('X-Editor')])).toEqual([[401, version], [200, version], [404, version]]);
});

it('puts the page of the present version at /editor/', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'editor-')), app = join(dir, 'app'), out = join(dir, 'out');
  mkdirSync(app);
  symlinkSync(resolve(import.meta.dirname, '../../node_modules'), join(app, 'node_modules'));
  writeFileSync(join(app, 'package.json'), '{"type":"module"}');
  writeFileSync(join(app, 'index.html'), '<!doctype html><title>Editor</title><script type="module" src="/main.js"></script>');
  writeFileSync(join(app, 'main.js'), 'document.title = __V__;');
  writeFileSync(join(app, 'vite.config.js'), 'export default { define: { __V__: JSON.stringify(process.env.EDITOR_VERSION) } };');
  const stale = join(out, 'cccccccccc');
  mkdirSync(stale, { recursive: true });
  try {
    await buildEditors({ now: A, before: B }, { out, dir: app });
    const page = readFileSync(join(out, 'index.html'), 'utf8'), script = /src="\/editor\/a{10}\/(assets\/[^"]+\.js)"/.exec(page)?.[1];
    expect(readFileSync(join(out, versionOf(A), 'index.html'), 'utf8')).toBe(page);
    expect(readFileSync(join(out, versionOf(A), script!), 'utf8')).toContain('aaaaaaaaaa');
    // Only this one is made from a folder, and nothing of older builds is left.
    expect(readdirSync(out).sort()).toEqual(['aaaaaaaaaa', 'index.html']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('stops the build when the editor can\'t be made', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'editor-'));
  symlinkSync(resolve(import.meta.dirname, '../../node_modules'), join(dir, 'node_modules'));
  try {
    await expect(buildEditors({ now: A, before: null }, { out: join(dir, 'out'), dir })).rejects.toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('lets browsers keep its files for good, but never its page', () => {
  const rules = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  expect(rules).toMatch(/^\/editor\/:version\/assets\/\*\n  Cache-Control: public, max-age=31536000, immutable$/m);
  expect(rules).toMatch(/^\/editor\/\n  Cache-Control: no-store$/m);
});
