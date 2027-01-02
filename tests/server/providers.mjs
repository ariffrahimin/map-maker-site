// A stand-in for Google's and Discord's login, for tests. Anyone may come in under any name.
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

export const KEYS = { GOOGLE_ID: 'google-id', GOOGLE_SECRET: 'google-secret', DISCORD_ID: 'discord-id', DISCORD_SECRET: 'discord-secret' };
const KEY = { google: [KEYS.GOOGLE_ID, KEYS.GOOGLE_SECRET], discord: [KEYS.DISCORD_ID, KEYS.DISCORD_SECRET] };
const ISSUER = { google: 'https://accounts.google.com', discord: 'https://discord.com' };
const e = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function startProviders(port) {
  const codes = new Map(), tokens = new Map();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`), [, provider, ...rest] = url.pathname.split('/'), what = rest.join('/'), q = url.searchParams;
    const json = (status, body) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (!Object.hasOwn(KEY, provider)) return json(404, {});
    if (what === 'authorize') {
      if (q.get('client_id') !== KEY[provider][0] || q.get('code_challenge_method') !== 'S256') return json(400, { error: 'invalid_request' });
      const fields = ['redirect_uri', 'state', 'code_challenge'].map((n) => `<input type="hidden" name="${n}" value="${e(q.get(n))}">`).join('');
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(`<!doctype html><title>${provider}</title><h1>Stand-in for ${provider}</h1><form action="/${provider}/choose">${fields}<label>Name <input name="name" value="Mira"></label><button name="go" value="yes">Continue</button><button name="go" value="no">Cancel</button></form>`);
    }
    if (what === 'choose') {
      const to = new URL(q.get('redirect_uri')), code = randomUUID();
      codes.set(code, { name: q.get('name'), challenge: q.get('code_challenge'), back: q.get('redirect_uri') });
      to.search = new URLSearchParams({ ...(q.get('go') === 'yes' ? { code } : { error: 'access_denied' }), state: q.get('state'), iss: ISSUER[provider] }).toString();
      return res.writeHead(302, { Location: to.href }).end();
    }
    if (what === 'token' && req.method === 'POST') {
      let text = '';
      for await (const part of req) text += part;
      const f = new URLSearchParams(text), found = codes.get(f.get('code')), [id, secret] = KEY[provider];
      codes.delete(f.get('code'));
      if (!found || f.get('client_id') !== id || f.get('client_secret') !== secret || f.get('redirect_uri') !== found.back
        || createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') !== found.challenge) return json(400, { error: 'invalid_grant' });
      const token = randomUUID(), claims = { iss: ISSUER.google, aud: id, exp: Date.now() / 1000 + 600, sub: `g-${found.name}`, name: found.name };
      tokens.set(token, found.name);
      return json(200, { access_token: token, token_type: 'Bearer', ...(provider === 'google' ? { id_token: `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` } : {}) });
    }
    if (what === 'users/@me') {
      const name = tokens.get((req.headers.authorization ?? '').replace('Bearer ', ''));
      return name === undefined ? json(401, {}) : json(200, { id: `d-${name}`, username: 'someone', global_name: name });
    }
    return json(404, {});
  });
  return new Promise((done, failed) => server.on('error', failed).listen(port, () => done(server)));
}
