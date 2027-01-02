// Writes every page to public/ (git-ignored there), which Vite copies into dist/.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allPages } from './site/pages.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pages = allPages(root);
// Pages of an earlier build that are gone now must not stay behind.
for (const dir of ['features', 'maps', 'art-packs', 'download', 'guide', 'changelog', 'login', 'account', 'privacy', 'terms']) rmSync(resolve(root, 'public', dir), { recursive: true, force: true });
for (const [file, html] of Object.entries(pages)) {
  const to = resolve(root, 'public', file);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, html);
}
