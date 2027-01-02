// The built site with its functions on this computer: Cloudflare's own server with an empty database and bucket, and a
// stand-in for Google and Discord. `npm run build` first, then `npm run serve:accounts`. Everything is gone when it stops.
// HTTPS=1: over https, with a certificate that no browser trusts.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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
// One small art pack, the one the app's own tests use.
const zip = readFileSync(resolve(root, 'tests/server/small-pack.zip')), list = join(state, 'packs.json');
writeFileSync(list, JSON.stringify({ format: 1, packs: [{
  id: 'small-pack', name: 'Small pack', version: 1, needs: '0.9.0', blurb: 'Four things to test with.', pieces: 4, maps: 2, rooms: 1,
  size: zip.length, file: 'small-pack-1.zip', picture: 'small-pack.webp', sha256: createHash('sha256').update(zip).digest('hex'),
}] }));
for (const [name, file] of [['packs.json', list], ['small-pack-1.zip', resolve(root, 'tests/server/small-pack.zip')], ['small-pack.webp', resolve(root, 'public/img/stains.webp')]])
  execFileSync(process.execPath, [wrangler, 'r2', 'object', 'put', `packs/${name}`, '--local', '--file', file, '--config', join(state, 'wrangler.toml'), '--persist-to', join(state, 'v')], { env, stdio: ['ignore', 'ignore', 'inherit'] });

const providers = await startProviders(LOGIN_PORT);
const bindings = { ...KEYS, SIGN_IN_AT: `http://localhost:${LOGIN_PORT}`, APP_REPO: 'nobody/nothing', GITHUB_TOKEN: 'none' };
const site = spawn(process.execPath, [
  wrangler, 'pages', 'dev', resolve(root, 'dist'), '--port', String(PORT), '--compatibility-date', '2026-12-01', '--persist-to', join(state, 'v'), '--log-level', 'warn', '--local-protocol', process.env.HTTPS ? 'https' : 'http',
  ...(process.env.CERT ? ['--https-key-path', `${process.env.CERT}/key.pem`, '--https-cert-path', `${process.env.CERT}/cert.pem`] : []),
  '--d1', 'DB=local', '--r2', 'FILES', '--r2', 'PACKS=packs', ...Object.entries(bindings).flatMap(([k, v]) => ['--binding', `${k}=${v}`]),
], { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
const stop = () => { providers.close(); site.kill('SIGTERM'); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
site.on('exit', (code) => process.exit(code ?? 0));
