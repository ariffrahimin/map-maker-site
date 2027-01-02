// Builds the editor, which lives in the app's repository, into public/editor/ (git-ignored there): the version that is
// online now and the one before it, whose open windows may still ask for its files. content/editor.json names their commits.
//   EDITOR_DIR=<checkout>  takes a folder on this computer in place of the present version
//   EDITOR=skip            builds none, for work on the other pages
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const APP = 'ariffrahimin/roll20-map-maker';
/** Cloudflare Pages takes no larger file, in bytes. */
const LARGEST = 25 * 1024 * 1024;
const root = resolve(fileURLToPath(import.meta.url), '../..');
const exec = promisify(execFile);

/** @param {string} commit */
export const versionOf = (commit) => commit.slice(0, 10);

/** @param {any} e @returns {{ now: string, before: string | null }} */
export function checkEditor(e) {
  const commit = (/** @type {unknown} */ c) => typeof c === 'string' && /^[0-9a-f]{40}$/.test(c);
  if (!commit(e.now) || !(e.before === null || (commit(e.before) && versionOf(e.before) !== versionOf(e.now)))) throw new Error('content/editor.json must name one commit, or two different ones, by all 40 digits.');
  return e;
}

/** @param {string} dir @param {string[]} args @param {Record<string, string>} env */
const run = async (dir, args, env = {}) => {
  try {
    await exec(args[0], args.slice(1), { cwd: dir, env: { ...process.env, ...env }, maxBuffer: 50_000_000 });
  } catch (/** @type {any} */ e) {
    throw new Error(`${args.slice(0, 3).join(' ')} failed for the editor:\n${`${e.stdout ?? ''}${e.stderr ?? ''}`.slice(-3000) || e.message}`);
  }
};

/** The app's files at a commit, with what its build needs. @param {string} commit @param {string} to */
async function fetchApp(commit, to) {
  const res = await fetch(`https://codeload.github.com/${APP}/tar.gz/${commit}`);
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for the editor's commit ${commit}.`);
  const file = `${to}.tar.gz`;
  await writeFile(file, new Uint8Array(await res.arrayBuffer()));
  await mkdir(to);
  await run(to, ['tar', '-xzf', file, '--strip-components=1']);
  await run(to, ['npm', 'ci', '--include=dev', '--no-audit', '--no-fund']);
}

/** @param {string} dir @param {string} version @param {string} to */
async function buildOne(dir, version, to) {
  if (!existsSync(join(dir, 'index.html'))) throw new Error(`There is no editor in ${dir}.`);
  await run(dir, [process.execPath, 'node_modules/vite/bin/vite.js', 'build', '--base', `/editor/${version}/`, '--outDir', to, '--emptyOutDir'], { EDITOR_VERSION: version, NODE_ENV: 'production' });
  for (const f of await readdir(to, { recursive: true })) if ((await stat(join(to, f))).size > LARGEST) throw new Error(`${f} of the editor is larger than Cloudflare takes.`);
}

/**
 * @param {{ now: string, before: string | null }} editor
 * @param {{ out: string, dir?: string }} where `dir`: a checkout to build in place of the present version, and alone
 */
export async function buildEditors({ now, before }, { out, dir }) {
  const work = await mkdtemp(join(tmpdir(), 'map-maker-editor-')), versions = before && !dir ? [now, before] : [now];
  try {
    await mkdir(out, { recursive: true });
    for (const commit of versions) {
      const version = versionOf(commit), there = join(out, version), fromGitHub = join(there, '.commit');
      // A commit never changes, so a build of it that is here already is as good as a new one.
      if (!dir && existsSync(fromGitHub) && (await readFile(fromGitHub, 'utf8')) === commit) continue;
      const app = dir ? resolve(dir) : join(work, version), made = join(work, `${version}-made`);
      if (!dir) await fetchApp(commit, app);
      await buildOne(app, version, made);
      if (!dir) await writeFile(join(made, '.commit'), commit);
      await rm(there, { recursive: true, force: true });
      await rename(made, there).catch(() => cp(made, there, { recursive: true }));
    }
    for (const f of await readdir(out)) if (!versions.map(versionOf).includes(f)) await rm(join(out, f), { recursive: true, force: true });
    await cp(join(out, versionOf(now), 'index.html'), join(out, 'index.html'));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.env.EDITOR !== 'skip') {
  const editor = checkEditor(JSON.parse(await readFile(join(root, 'content/editor.json'), 'utf8'))), out = join(root, 'public/editor');
  await buildEditors(editor, { out, dir: process.env.EDITOR_DIR });
  console.log(`The editor ${versionOf(editor.now)}${process.env.EDITOR_DIR ? ` from ${process.env.EDITOR_DIR}` : ''} is in public/editor/.`);
}
