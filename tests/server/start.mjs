// The built site with its functions on this computer: Cloudflare's own server with an empty database and bucket, and a
// stand-in for Google and Discord. `npm run build` first, then `npm run serve:accounts`. Everything is gone when it stops.
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEYS, startProviders } from './providers.mjs';

const PORT = 4175, LOGIN_PORT = 4176;
const root = resolve(fileURLToPath(import.meta.url), '../../..'), state = mkdtempSync(join(tmpdir(), 'map-maker-accounts-'));
const wrangler = resolve(root, 'node_modules/wrangler/bin/wrangler.js'), env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: 'true' };
// The settings of the real site stay out of the repository; these name nothing of it.
writeFileSync(join(state, 'wrangler.toml'), 'name = "local"\ncompatibility_date = "2026-12-01"\n[[d1_databases]]\nbinding = "DB"\ndatabase_name = "local"\ndatabase_id = "local"\n');
execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', '--local', '--yes', '--file', resolve(root, 'db/schema.sql'), '--config', join(state, 'wrangler.toml'), '--persist-to', join(state, 'v')], { env, stdio: ['ignore', 'ignore', 'inherit'] });

const providers = await startProviders(LOGIN_PORT);
const bindings = { ...KEYS, SIGN_IN_AT: `http://localhost:${LOGIN_PORT}`, APP_REPO: 'nobody/nothing', GITHUB_TOKEN: 'none' };
const site = spawn(process.execPath, [
  wrangler, 'pages', 'dev', resolve(root, 'dist'), '--port', String(PORT), '--compatibility-date', '2026-12-01', '--persist-to', join(state, 'v'), '--log-level', 'warn',
  '--d1', 'DB=local', '--r2', 'FILES', '--r2', 'PACKS', ...Object.entries(bindings).flatMap(([k, v]) => ['--binding', `${k}=${v}`]),
], { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
const stop = () => { providers.close(); site.kill('SIGTERM'); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
site.on('exit', (code) => process.exit(code ?? 0));
