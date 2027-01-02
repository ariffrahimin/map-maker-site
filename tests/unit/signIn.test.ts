import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onRequestGet as go } from '../../functions/api/login/[provider]/index';
import { onRequestGet as back } from '../../functions/api/login/[provider]/back';
import { fakeD1, type FakeD1 } from './fakeD1';

const SITE = 'https://site.test', IDS = { GOOGLE_ID: 'g-id', GOOGLE_SECRET: 'g-secret', DISCORD_ID: 'd-id', DISCORD_SECRET: 'd-secret' };
const NOW = Date.UTC(2027, 0, 2, 12);
let db: FakeD1, person: Record<string, unknown>, claims: Record<string, unknown>, asked: { url: string; init: RequestInit }[], broken: (() => Response) | null, errors: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  db = fakeD1();
  person = { id: '42', sub: '42', username: 'mira_gm', global_name: 'Mira', name: 'Mira', email: 'mira@mail.test' };
  claims = {};
  asked = [];
  broken = null;
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    asked.push({ url: String(url), init });
    if (broken) return broken();
    if (String(url).endsWith('/users/@me')) return Response.json(person);
    const token = { iss: 'https://accounts.google.com', aud: 'g-id', exp: NOW / 1000 + 3600, sub: person.sub, name: person.name, email: person.email, ...claims };
    return Response.json({ access_token: 'secret-token', token_type: 'Bearer', id_token: `e30.${Buffer.from(JSON.stringify(token)).toString('base64url')}.sig` });
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** One browser with its cookies. */
function browser() {
  const jar = new Map<string, string>();
  const visit = async (path: string) => {
    const url = new URL(path, SITE), [, , , provider, rest] = url.pathname.split('/');
    const request = new Request(url, { headers: { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } });
    const res = await (rest ? back : go)({ request, env: { ...IDS, DB: db }, params: { provider } } as never);
    for (const c of res.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(c)!;
      if (/Max-Age=0/.test(c)) jar.delete(name); else jar.set(name, value);
    }
    return { status: res.status, to: res.headers.get('Location')!, cookies: res.headers.getSetCookie() };
  };
  const start = async (provider: string, to = 'editor') => new URL((await visit(`/api/login/${provider}?to=${to}`)).to);
  const finish = (provider: string, at: URL, more = '') => visit(`/api/login/${provider}/back?code=secret-code&state=${at.searchParams.get('state')}${more}`);
  return { jar, visit, start, finish, login: async (provider: string, to = 'editor') => finish(provider, await start(provider, to)) };
}
const rows = async (sql: string) => (await db.prepare(sql).all()).results;
const accounts = () => rows('SELECT name, joined, seen FROM accounts ORDER BY rowid');

it.each([
  ['google', 'https://accounts.google.com/o/oauth2/v2/auth', 'openid profile', 'g-id'],
  ['discord', 'https://discord.com/oauth2/authorize', 'identify', 'd-id'],
])('sends people to %s with the least it can ask for', async (provider, address, scope, id) => {
  const b = browser(), res = await b.visit(`/api/login/${provider}?to=editor`), url = new URL(res.to), q = Object.fromEntries(url.searchParams);
  expect([res.status, url.origin + url.pathname]).toEqual([302, address]);
  expect(q).toMatchObject({ client_id: id, scope, response_type: 'code', code_challenge_method: 'S256', redirect_uri: `${SITE}/api/login/${provider}/back` });
  expect(q.state).toMatch(/^[\w-]{43}$/);
  expect(res.cookies).toHaveLength(1);
  expect(res.cookies[0]).toMatch(/^__Host-mm-in=[^;]+; Path=\/; Max-Age=600; HttpOnly; Secure; SameSite=Lax$/);
  expect(url.href).not.toContain('email');
  await b.finish(provider, url);
  const form = new URLSearchParams(asked[0].init.body as string);
  expect(Object.fromEntries(form)).toMatchObject({ grant_type: 'authorization_code', code: 'secret-code', redirect_uri: q.redirect_uri });
  expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(q.code_challenge);
});

it.each(['google', 'discord'])('makes an account at the first login with %s and finds it at the second', async (provider) => {
  const b = browser(), first = await b.login(provider);
  expect([first.status, first.to]).toEqual([302, '/editor/']);
  expect([...b.jar.keys()]).toEqual(['__Host-mm']);
  expect(await accounts()).toEqual([{ name: 'Mira', joined: NOW, seen: NOW }]);
  vi.setSystemTime(NOW + 5000);
  await browser().login(provider);
  expect(await accounts()).toEqual([{ name: 'Mira', joined: NOW, seen: NOW + 5000 }]);
  expect(JSON.stringify(await rows('SELECT * FROM accounts, logins, sessions'))).not.toContain('mail.test');
});

it('gives two people of one name two accounts', async () => {
  await browser().login('google');
  person.sub = '43';
  await browser().login('google');
  expect(await accounts()).toHaveLength(2);
});

it('makes one account when the first login comes twice at once', async () => {
  const one = browser(), two = browser(), [a, b] = [await one.start('google'), await two.start('google')];
  const both = await Promise.all([one.finish('google', a), two.finish('google', b)]);
  expect(both.map((r) => r.to)).toEqual(['/editor/', '/editor/']);
  expect(await accounts()).toHaveLength(1);
});

it("refuses a state that isn't this browser's", async () => {
  const b = browser(), url = await b.start('google'), other = browser();
  expect((await other.finish('google', url)).to).toBe('/login/?problem=stale');
  await other.start('google');
  expect((await other.finish('google', url)).to).toBe('/login/?problem=stale');
  expect((await b.finish('discord', url)).to).toBe('/login/?problem=stale');
  expect((await b.visit('/api/login/google/back?code=x')).to).toBe('/login/?problem=stale');
  expect([asked.length, (await rows('SELECT * FROM sessions')).length]).toEqual([0, 0]);
});

it('says so when someone cancels', async () => {
  const b = browser(), url = await b.start('discord'), res = await b.visit(`/api/login/discord/back?error=access_denied&state=${url.searchParams.get('state')}`);
  expect(res.to).toBe('/login/?problem=cancelled');
  expect(b.jar.size).toBe(0);
  expect((await b.login('discord')).to).toBe('/editor/');
});

it('lets the later of two tabs in', async () => {
  const b = browser(), first = await b.start('google'), second = await b.start('google');
  expect((await b.finish('google', first)).to).toBe('/login/?problem=stale');
  expect((await b.finish('google', second)).to).toBe('/editor/');
});

it.each([[{ aud: 'another' }], [{ iss: 'https://evil.test' }], [{ exp: NOW / 1000 - 1 }], [{ sub: '' }]])('refuses a Google answer that isn\'t for us or is out of date: %j', async (wrong) => {
  claims = wrong;
  expect((await browser().login('google')).to).toBe('/login/?problem=provider');
  expect(await accounts()).toEqual([]);
});

it('refuses an answer that names another sender', async () => {
  const b = browser();
  expect((await b.finish('discord', await b.start('discord'), '&iss=https%3A%2F%2Fevil.test')).to).toBe('/login/?problem=provider');
  expect((await b.finish('discord', await b.start('discord'), '&iss=https%3A%2F%2Fdiscord.com')).to).toBe('/editor/');
});

it('adds a second way to log in', async () => {
  const b = browser();
  await b.login('google');
  const res = await b.login('discord', 'add');
  expect(res.to).toBe('/account/');
  expect(await accounts()).toHaveLength(1);
  expect(await rows('SELECT provider FROM logins ORDER BY provider')).toEqual([{ provider: 'discord' }, { provider: 'google' }]);
  expect((await b.login('discord', 'add')).to).toBe('/account/');
});

it("doesn't take a login from another account", async () => {
  await browser().login('discord');
  const b = browser();
  await b.login('google');
  const before = await rows('SELECT * FROM logins ORDER BY provider');
  expect((await b.login('discord', 'add')).to).toBe('/account/?problem=taken');
  expect(await rows('SELECT * FROM logins ORDER BY provider')).toEqual(before);
});

it('adds nothing once the login has ended', async () => {
  const b = browser();
  await b.login('google');
  const url = await b.start('discord', 'add');
  b.jar.delete('__Host-mm');
  expect((await b.finish('discord', url)).to).toBe('/login/?problem=stale');
  expect(await accounts()).toHaveLength(1);
});

it.each([['add', '/account/?problem=other'], ['add-window', '/login/done/?problem=other']])('adds nothing when somebody else is logged in by now: %s', async (to, place) => {
  const b = browser();
  await b.login('google');
  const mira = await db.prepare('SELECT id FROM accounts').first<string>('id');
  const begun = await b.start('discord', to), cookie = b.jar.get('__Host-mm-in')!;
  person.sub = '43';
  await b.login('google');
  // Begun as Mira, back as Tom.
  b.jar.set('__Host-mm-in', cookie);
  expect((await b.finish('discord', begun)).to).toBe(place);
  // The page still shows Mira, and Tom is logged in.
  const res = await b.visit(`/api/login/discord?to=${to}&for=${mira}`);
  expect([res.to, res.cookies.length]).toEqual([place, 1]);
  const tom = await db.prepare('SELECT id FROM accounts WHERE id <> ?').bind(mira).first<string>('id');
  expect((await b.visit(`/api/login/discord?to=${to}&for=${tom}`)).to).toMatch(/^https:\/\/discord/);
  expect(await rows('SELECT provider FROM logins')).toEqual([{ provider: 'google' }, { provider: 'google' }]);
});

it('a window that took too long still knows what it was for', async () => {
  const b = browser();
  await b.login('google');
  for (const [to, place] of [['add-window', '/login/done/?problem=stale'], ['window', '/login/?problem=stale&to=window']]) {
    const url = await b.start('discord', to);
    b.jar.delete('__Host-mm-in');
    expect((await b.finish('discord', url)).to).toBe(place);
  }
});

it('adds a second way from a window, which then says how it went', async () => {
  const taken = browser();
  await taken.login('discord');
  person.id = '43';
  const b = browser();
  await b.login('google');
  const cancel = await b.start('discord', 'add-window');
  expect((await b.visit(`/api/login/discord/back?error=access_denied&state=${cancel.searchParams.get('state')}`)).to).toBe('/login/done/?problem=cancelled');
  const first = await b.start('discord', 'add-window');
  await b.start('discord', 'add-window');
  expect((await b.finish('discord', first)).to).toBe('/login/done/?problem=stale');
  expect((await b.login('discord', 'add-window')).to).toBe('/login/done/');
  expect(await accounts()).toHaveLength(2);
  person.id = '42';
  expect((await b.login('discord', 'add-window')).to).toBe('/login/done/?problem=taken');
  expect(await rows('SELECT 1 FROM logins')).toHaveLength(3);
});

it('leaves a changed name alone at the next login', async () => {
  const b = browser();
  await b.login('google');
  await db.prepare("UPDATE accounts SET name = 'Ash'").run();
  await b.login('google');
  expect(await accounts()).toMatchObject([{ name: 'Ash' }]);
});

it('goes where the person came from', async () => {
  const b = browser();
  expect((await b.login('google', 'window')).to).toBe('/login/done/');
  expect((await b.login('google', 'account')).to).toBe('/account/');
  expect((await b.login('google', 'https://evil.test')).to).toBe('/editor/');
  const url = await b.start('google', 'window');
  expect((await b.visit(`/api/login/google/back?error=access_denied&state=${url.searchParams.get('state')}`)).to).toBe('/login/?problem=cancelled&to=window');
});

it('leaves one login behind in a browser, not two', async () => {
  const b = browser();
  await b.login('google');
  await b.login('google');
  expect(await rows('SELECT hash FROM sessions')).toHaveLength(1);
});

it.each([['  龍のGM🐉 ', '龍のGM🐉'], ['🐉'.repeat(200), '🐉'.repeat(80)], ['  ', 'Game master'], [undefined, 'Game master'], ['a\u0000b\nc\ud800', 'ab c']])('keeps the name %j as %j', async (given, kept) => {
  person.name = given;
  await browser().login('google');
  expect(await accounts()).toMatchObject([{ name: kept }]);
});

it("takes Discord's own name when there is no shown one", async () => {
  person.global_name = null;
  await browser().login('discord');
  expect(await accounts()).toMatchObject([{ name: 'mira_gm' }]);
});

it('says nothing secret when a provider fails', async () => {
  for (const how of [() => new Response('{"error":"secret-token"}', { status: 500 }), () => { throw new Error('no way to secret-code'); }, () => new Response('<html>')]) {
    broken = how;
    for (const provider of ['google', 'discord']) expect((await browser().login(provider)).to).toBe('/login/?problem=provider');
  }
  expect(errors).toHaveBeenCalledTimes(6);
  expect(errors.mock.calls.flat().join()).not.toMatch(/secret/);
});

it('says so while the site has no keys, and knows no other provider', async () => {
  const at = (provider: string, env: object) => go({ request: new Request(`${SITE}/api/login/${provider}`), env, params: { provider } } as never);
  expect((await at('google', { DB: db })).headers.get('Location')).toBe('/login/?problem=provider');
  expect((await at('google', IDS)).headers.get('Location')).toBe('/login/?problem=provider');
  expect((await at('constructor', { ...IDS, DB: db })).status).toBe(404);
});

it('logs in at cartogrim.com whoever starts at the old address, so that an account lives in one place', async () => {
  const visit = (host: string) => go({ env: { ...IDS, DB: db }, params: { provider: 'google' }, request: new Request(`https://${host}/api/login/google?to=window`) } as never);
  const res = await visit('map-maker-site.pages.dev');
  expect([res.status, res.headers.get('Location'), res.headers.get('Set-Cookie')]).toEqual([302, 'https://cartogrim.com/api/login/google?to=window', null]);
  // Previews log in where they are.
  for (const host of ['accounts.map-maker-site.pages.dev', 'cartogrim.com']) expect((await visit(host)).headers.get('Location'), host).not.toContain('https://cartogrim.com');
});
