// Renders content/changelog/*.md to public/changelog/ (git-ignored), which Vite copies into dist/.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readReleases, renderIndex, renderRelease } from './changelog.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/changelog');
const releases = readReleases(resolve(root, 'content/changelog'));

rmSync(out, { recursive: true, force: true });
const write = (dir, html) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'index.html'), html);
};
write(out, renderIndex(releases));
for (const r of releases) write(resolve(out, r.version), renderRelease(r, releases));
