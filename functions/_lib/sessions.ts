import type { D1Database } from '@cloudflare/workers-types';

export interface Account {
  id: string;
  name: string;
  plan: string;
  joined: number;
  seen: number;
  bytes: number;
}

const DAY = 86_400_000;
export const COOKIE = '__Host-mm', LASTS = 30 * DAY;

/** A random name, in letters that fit an address and a cookie. */
export function randomId(bytes: number): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export const base64url = (b: Uint8Array): string =>
  btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

export async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/** A cookie that only this site gets back, over https, and no script can read. */
export const setCookie = (name: string, value: string, seconds: number): string =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

export function cookieOf(request: Request, name: string): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

const secretOf = (request: Request) => {
  const secret = cookieOf(request, COOKIE);
  return secret && /^[\w-]{43}$/.test(secret) ? secret : null;
};
const loginCookie = (secret: string) => setCookie(COOKIE, secret, LASTS / 1000);

/** Logs `account` in; the answer is the cookie to set. Only the secret's hash is kept. */
export async function newSession(db: D1Database, account: string, now: number): Promise<string> {
  const secret = randomId(32);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE account = ? AND until <= ?').bind(account, now),
    db.prepare('INSERT INTO sessions (hash, account, until) VALUES (?, ?, ?)').bind(hex(await sha256(secret)), account, now + LASTS),
  ]);
  return loginCookie(secret);
}

/** Who is asking. `renew` is the cookie to set again, at most once a day. */
export async function readSession(db: D1Database, request: Request, now: number): Promise<{ account: Account; renew: string | null } | null> {
  const secret = secretOf(request);
  if (!secret) return null;
  const hash = hex(await sha256(secret));
  const row = await db
    .prepare('SELECT a.id, a.name, a.plan, a.joined, a.seen, a.bytes, s.until FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.hash = ?')
    .bind(hash).first<Account & { until: number }>();
  if (!row) return null;
  const { until, ...account } = row;
  if (until <= now) {
    await db.prepare('DELETE FROM sessions WHERE hash = ?').bind(hash).run();
    return null;
  }
  if (until - now > LASTS - DAY) return { account, renew: null };
  await db.batch([
    db.prepare('UPDATE sessions SET until = ? WHERE hash = ?').bind(now + LASTS, hash),
    db.prepare('UPDATE accounts SET seen = ? WHERE id = ?').bind(now, account.id),
  ]);
  return { account: { ...account, seen: now }, renew: loginCookie(secret) };
}

/** Ends this login, or every login of its account. The answer is a cookie that clears the browser's. */
export async function endSession(db: D1Database, request: Request, everywhere: boolean): Promise<string> {
  const secret = secretOf(request);
  if (secret) {
    const mine = everywhere ? 'account = (SELECT account FROM sessions WHERE hash = ?)' : 'hash = ?';
    await db.prepare(`DELETE FROM sessions WHERE ${mine}`).bind(hex(await sha256(secret))).run();
  }
  return setCookie(COOKIE, '', 0);
}
