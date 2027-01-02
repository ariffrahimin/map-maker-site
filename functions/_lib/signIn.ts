import type { D1Database } from '@cloudflare/workers-types';
import type { Env } from './env';
import { cleanName } from './names';
import { base64url, cookieOf, randomId, setCookie, sha256 } from './sessions';

export type Provider = 'google' | 'discord';
/** Where the person goes on: the editor, the account page, a window that closes, or a second login for the account, from its page or from a window. */
export type Goal = 'editor' | 'account' | 'window' | 'add' | 'add-window';
export interface Person {
  provider: Provider;
  /** The provider's number for the person. */
  subject: string;
  name: string;
}
export type Problem = 'cancelled' | 'stale' | 'provider' | 'taken' | 'other';

export class SignInError extends Error {
  constructor(readonly kind: Problem, readonly to: Goal, what: string) {
    super(what);
    this.name = 'SignInError';
  }
}

const GOALS: readonly Goal[] = ['editor', 'account', 'window', 'add', 'add-window'];
const PROVIDERS: readonly Provider[] = ['google', 'discord'];
const COOKIE = '__Host-mm-in', SECONDS = 600, TIMEOUT_MS = 8000;

export const isProvider = (p: unknown): p is Provider => PROVIDERS.includes(p as Provider);
export const goalOf = (to: string | null): Goal => (GOALS.includes(to as Goal) ? (to as Goal) : 'editor');
export const isAdding = (to: Goal): boolean => to === 'add' || to === 'add-window';
export const clearSignIn = setCookie(COOKIE, '', 0);

interface Setup { id: string; secret: string; authorize: string; token: string; me: string; issuers: string[]; scope: string; prompt: string }

function setupOf(env: Env, provider: Provider): Setup | null {
  const [id, secret] = provider === 'google' ? [env.GOOGLE_ID, env.GOOGLE_SECRET] : [env.DISCORD_ID, env.DISCORD_SECRET];
  if (!id || !secret || !env.DB) return null;
  // Only ever an address on this same computer, so that a slip in the settings can't send people elsewhere.
  const stand = env.SIGN_IN_AT?.startsWith('http://localhost:') ? `${env.SIGN_IN_AT}/${provider}` : null;
  const at = (path: string, real: string) => (stand ? stand + path : real);
  return provider === 'google'
    ? {
        id, secret, me: '', scope: 'openid profile', prompt: 'select_account', issuers: ['https://accounts.google.com', 'accounts.google.com'],
        authorize: at('/authorize', 'https://accounts.google.com/o/oauth2/v2/auth'), token: at('/token', 'https://oauth2.googleapis.com/token'),
      }
    : {
        id, secret, scope: 'identify', prompt: 'none', issuers: ['https://discord.com'],
        authorize: at('/authorize', 'https://discord.com/oauth2/authorize'), token: at('/token', 'https://discord.com/api/oauth2/token'), me: at('/users/@me', 'https://discord.com/api/users/@me'),
      };
}

const backAt = (origin: string, provider: Provider) => `${origin}/api/login/${provider}/back`;

/** The provider's page, and the cookie that knows this try again. `account` is the one that a second login is for. */
export async function begin(env: Env, origin: string, provider: Provider, to: Goal, account = ''): Promise<{ location: string; cookie: string }> {
  const s = setupOf(env, provider);
  if (!s) throw new SignInError('provider', to, 'not set up');
  // The goal goes along, for when the cookie has run out.
  const state = randomId(32) + (to === 'editor' ? '' : `~${to}`), verifier = randomId(32), url = new URL(s.authorize);
  url.search = new URLSearchParams({
    client_id: s.id, redirect_uri: backAt(origin, provider), response_type: 'code', scope: s.scope, prompt: s.prompt,
    state, code_challenge: base64url(await sha256(verifier)), code_challenge_method: 'S256',
  }).toString();
  return { location: url.href, cookie: setCookie(COOKIE, [provider, to, state, verifier, account].join('.'), SECONDS) };
}

/** Who came back from the provider. What is wrong is said without anything the provider or the browser sent. */
export async function finish(env: Env, request: Request, provider: Provider): Promise<{ person: Person; to: Goal; account: string }> {
  const url = new URL(request.url), q = url.searchParams;
  const [from, goal, state, verifier, account = ''] = (cookieOf(request, COOKIE) ?? '').split('.'), to = goalOf(goal);
  if (from !== provider || !state || q.get('state') !== state) throw new SignInError('stale', from ? to : goalOf((q.get('state') ?? '').split('~')[1]), 'another state');
  const fail = (what: string) => new SignInError('provider', to, what);
  if (q.has('error')) throw q.get('error') === 'access_denied' ? new SignInError('cancelled', to, 'cancelled') : fail('the provider refused');
  const s = setupOf(env, provider), code = q.get('code');
  if (!s) throw fail('not set up');
  if (q.has('iss') && !s.issuers.includes(q.get('iss')!)) throw fail('another sender');
  if (!code) throw fail('no code');

  const ask = async (what: string, address: string, init: RequestInit): Promise<Record<string, unknown>> => {
    let res: Response;
    try {
      res = await fetch(address, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw fail(`${what}: no answer`);
    }
    const body: unknown = res.ok ? await res.json().catch(() => null) : null;
    if (!body || typeof body !== 'object') throw fail(`${what}: ${res.status}`);
    return body as Record<string, unknown>;
  };
  const token = await ask('token', s.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: backAt(url.origin, provider), client_id: s.id, client_secret: s.secret, code_verifier: verifier }).toString(),
  });
  let subject: unknown, name: unknown;
  if (provider === 'google') {
    // It came straight from Google over https, so that its signature needs no second look.
    const c = claimsOf(token.id_token);
    if (!c || c.aud !== s.id || !s.issuers.includes(String(c.iss)) || !(Number(c.exp) * 1000 > Date.now())) throw fail('id_token');
    [subject, name] = [c.sub, c.name];
  } else {
    const me = await ask('person', s.me, { headers: { Authorization: `Bearer ${String(token.access_token)}` } });
    [subject, name] = [me.id, me.global_name ?? me.username];
  }
  if (typeof subject !== 'string' || !subject || subject.length > 255) throw fail('no person');
  return { person: { provider, subject, name: cleanName(name, 'Game master') }, to, account };
}

function claimsOf(token: unknown): Record<string, unknown> | null {
  try {
    const part = String(token).split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const claims: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
    return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const find = (db: D1Database, p: Person) => db.prepare('SELECT account FROM logins WHERE provider = ? AND subject = ?').bind(p.provider, p.subject).first<string>('account');

/** The person's account; a new one at their first login. */
export async function accountFor(db: D1Database, person: Person, now: number): Promise<string> {
  let account = await find(db, person);
  if (!account) {
    const id = randomId(16);
    try {
      await db.batch([
        db.prepare('INSERT INTO accounts (id, name, joined, seen) VALUES (?, ?, ?, ?)').bind(id, person.name, now, now),
        db.prepare('INSERT INTO logins (provider, subject, account) VALUES (?, ?, ?)').bind(person.provider, person.subject, id),
      ]);
      return id;
    } catch (e) {
      // The same person came in twice at the same moment: the other one made the account.
      account = await find(db, person);
      if (!account) throw e;
    }
  }
  await db.prepare('UPDATE accounts SET seen = ? WHERE id = ?').bind(now, account).run();
  return account;
}

/** A second way into `account`. False when the login belongs to another one. */
export async function addLogin(db: D1Database, account: string, person: Person): Promise<boolean> {
  await db.prepare('INSERT OR IGNORE INTO logins (provider, subject, account) VALUES (?, ?, ?)').bind(person.provider, person.subject, account).run();
  return (await find(db, person)) === account;
}

const PLACES: Record<Goal, string> = { editor: '/editor/', account: '/account/', add: '/account/', window: '/login/done/', 'add-window': '/login/done/' };

export function sendTo(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const c of cookies) headers.append('Set-Cookie', c);
  return new Response(null, { status: 302, headers });
}

export const arrive = (to: Goal, cookies: string[]): Response => sendTo(PLACES[to], [clearSignIn, ...cookies]);

/** Back to where it began, with what went wrong. A try in another tab stays good. */
export function problem(provider: Provider, e: unknown): Response {
  const error = e instanceof SignInError ? e : new SignInError('provider', 'editor', 'failed');
  if (error.kind === 'provider') console.error(`login ${provider}: ${error.message}`);
  const place = error.to === 'add-window' || (error.to === 'add' && error.kind !== 'stale') ? PLACES[error.to] : '/login/';
  return sendTo(`${place}?problem=${error.kind}${error.to === 'window' ? '&to=window' : ''}`, error.kind === 'stale' ? [] : [clearSignIn]);
}
