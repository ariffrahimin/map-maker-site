import { describe, expect, it } from 'vitest';
import {
  clearSessionCookie,
  readCookie,
  sessionCookie,
  signSession,
  verifySession,
} from '../../functions/_lib/session';

const T = 1_800_000_000_000;
const CODE = 'EMBER-WYVERN-4821';

describe('signSession / verifySession', () => {
  it('verifies a fresh value to its code', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    expect(await verifySession(v, 'k', T)).toBe(CODE);
  });

  it('rejects an expired value', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    expect(await verifySession(v, 'k', T + 1001)).toBeNull();
  });

  it('rejects a value signed with another key', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    expect(await verifySession(v, 'other', T)).toBeNull();
  });

  it('rejects a changed signature character', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    const last = v[v.length - 1];
    const tampered = v.slice(0, -1) + (last === 'A' ? 'B' : 'A');
    expect(await verifySession(tampered, 'k', T)).toBeNull();
  });

  it('rejects a changed code', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    const tampered = v.replace(CODE, 'RAVEN-WYVERN-4821');
    expect(await verifySession(tampered, 'k', T)).toBeNull();
  });

  it('rejects a changed expiry', async () => {
    const v = await signSession(CODE, T + 1000, 'k');
    const parts = v.split('.');
    parts[1] = String(T + 999_999);
    expect(await verifySession(parts.join('.'), 'k', T)).toBeNull();
  });

  it.each([
    '',
    'a.b',
    'not-a-cookie',
    'a.b.c.d',
    '..',
    `${CODE}.${T + 1000}.`,
    `${CODE}.abc.!!!`,
    `${CODE}.${T + 1000}.%%%not-base64***`,
    `${CODE}.${T + 1000}.a`,
    '\u0000.￿.\ud800',
  ])('returns null, not a throw, for malformed value %j', async (bad) => {
    expect(await verifySession(bad, 'k', T)).toBeNull();
  });
});

describe('cookies', () => {
  it('sessionCookie carries the required attributes', () => {
    const c = sessionCookie('v');
    for (const part of ['mm_session=v', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) {
      expect(c).toContain(part);
    }
  });

  it('clearSessionCookie expires the cookie', () => {
    const c = clearSessionCookie();
    expect(c).toContain('mm_session=');
    expect(c).toContain('Max-Age=0');
  });

  it('readCookie finds a cookie among several', () => {
    const req = new Request('https://x.test/', { headers: { Cookie: 'a=1; mm_session=abc.def; b=2' } });
    expect(readCookie(req, 'mm_session')).toBe('abc.def');
  });

  it('readCookie returns null when absent', () => {
    expect(readCookie(new Request('https://x.test/', { headers: { Cookie: 'a=1' } }), 'mm_session')).toBeNull();
    expect(readCookie(new Request('https://x.test/'), 'mm_session')).toBeNull();
  });
});
