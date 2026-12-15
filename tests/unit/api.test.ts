import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../functions/_lib/env';
import { resetReleaseCache } from '../../functions/_lib/releases';
import { verifySession } from '../../functions/_lib/session';
import { onRequestPost as unlock } from '../../functions/api/unlock';
import { onRequestGet as session } from '../../functions/api/session';
import { onRequestPost as lock } from '../../functions/api/lock';
import { onRequestGet as version } from '../../functions/api/version';
import { onRequestGet as download } from '../../functions/api/download/[platform]';
import { FakeKv } from './fakeKv';

const CODE = 'EMBER-WYVERN-4821';
const TOKEN = 'ghp_secret_token_value';
const LOCATION = 'https://objects.example/signed-installer';

let kv: FakeKv;
let env: Env;
let fetchMock: ReturnType<typeof vi.fn>;
let errorSpy: ReturnType<typeof vi.spyOn>;

const releases = [
  {
    tag_name: 'v0.1.0',
    draft: false,
    prerelease: false,
    assets: [
      { id: 11, name: 'MapMaker.dmg', size: 1000 },
      { id: 22, name: 'MapMaker-setup.exe', size: 2000 },
    ],
  },
];

function githubOk(list: unknown = releases) {
  fetchMock.mockImplementation(async (url: string) => {
    if (String(url).includes('/releases/assets/')) return new Response(null, { status: 302, headers: { Location: LOCATION } });
    return new Response(JSON.stringify(list), { status: 200 });
  });
}

let pending: Promise<unknown>[];

function ctx(request: Request, params: Record<string, string> = {}) {
  return {
    request,
    env,
    params,
    waitUntil: (p: Promise<unknown>) => {
      pending.push(p);
    },
  } as unknown as Parameters<typeof unlock>[0];
}

function post(path: string, body: unknown, ip = '9.9.9.9') {
  return new Request(`https://site.test${path}`, {
    method: 'POST',
    headers: { 'CF-Connecting-IP': ip, 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function signIn(): Promise<string> {
  const res = await unlock(ctx(post('/api/unlock', { code: CODE })));
  return res.headers.get('Set-Cookie')!.split(';')[0];
}

function withCookie(path: string, cookie: string) {
  return new Request(`https://site.test${path}`, { headers: { Cookie: cookie } });
}

beforeEach(() => {
  pending = [];
  kv = new FakeKv();
  env = { TESTERS: kv.asKv(), GITHUB_TOKEN: TOKEN, SESSION_KEY: 'test-key', APP_REPO: 'o/r' };
  kv.map.set(`code:${CODE}`, { value: 'Sam' });
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  resetReleaseCache();
  githubOk();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/unlock', () => {
  it('accepts a messy code and sets a verifiable session cookie', async () => {
    const before = Date.now();
    const res = await unlock(ctx(post('/api/unlock', { code: ' ember wyvern 4821 ' })));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      name: 'Sam',
      version: '0.1.0',
      files: [
        { platform: 'mac', sizeBytes: 1000 },
        { platform: 'windows', sizeBytes: 2000 },
      ],
    });
    const cookie = res.headers.get('Set-Cookie')!;
    expect(cookie).toContain('mm_session=');
    expect(cookie).toContain('Max-Age=2592000');
    const value = cookie.split(';')[0].slice('mm_session='.length);
    expect(await verifySession(value, 'test-key', Date.now())).toBe(CODE);
    const expires = Number(value.split('.')[1]);
    expect(expires).toBeGreaterThanOrEqual(before + 30 * 86400_000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 30 * 86400_000);
  });

  it('answers 401 for an unknown code and records the failure', async () => {
    const res = await unlock(ctx(post('/api/unlock', { code: 'EMBER-WYVERN-0000' })));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unknown' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(JSON.parse((await kv.get('fail:9.9.9.9'))!).count).toBe(1);
  });

  it('counts an invalid-format code as a failure', async () => {
    const res = await unlock(ctx(post('/api/unlock', { code: 'nonsense' })));
    expect(res.status).toBe(401);
    expect(JSON.parse((await kv.get('fail:9.9.9.9'))!).count).toBe(1);
  });

  it('uses the "unknown" key when there is no CF-Connecting-IP', async () => {
    await unlock(ctx(new Request('https://site.test/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"code":"AB-CD-1234"}' })));
    expect(await kv.get('fail:unknown')).not.toBeNull();
  });

  it('locks out from the tenth failure, even for a valid code', async () => {
    for (let i = 0; i < 9; i++) {
      expect((await unlock(ctx(post('/api/unlock', { code: 'AB-CD-1234' })))).status).toBe(401);
    }
    const tenth = await unlock(ctx(post('/api/unlock', { code: 'AB-CD-1234' })));
    expect(tenth.status).toBe(429);
    expect(await tenth.json()).toEqual({ error: 'locked' });
    expect((await unlock(ctx(post('/api/unlock', { code: 'AB-CD-1234' })))).status).toBe(429);
    const locked = await unlock(ctx(post('/api/unlock', { code: CODE })));
    expect(locked.status).toBe(429);
    expect(await locked.json()).toEqual({ error: 'locked' });
    // another IP is unaffected
    expect((await unlock(ctx(post('/api/unlock', { code: CODE }, '8.8.8.8')))).status).toBe(200);
  });

  it('answers 400 for bad JSON or a missing code', async () => {
    expect((await unlock(ctx(post('/api/unlock', '{nope')))).status).toBe(400);
    expect((await unlock(ctx(post('/api/unlock', { code: 5 })))).status).toBe(400);
  });

  it('still answers 401 when recording the failure fails', async () => {
    kv.put = async () => {
      throw new Error('KV PUT failed: 429');
    };
    const res = await unlock(ctx(post('/api/unlock', { code: 'EMBER-WYVERN-0000' })));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unknown' });
    expect(errorSpy).toHaveBeenCalled();
  });

  it('refuses a cross-site Origin with 403, no cookie and no KV write', async () => {
    const req = post('/api/unlock', { code: 'EMBER-WYVERN-0000' });
    req.headers.set('Origin', 'https://evil.test');
    const res = await unlock(ctx(req));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'forbidden' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBeNull();
    expect(kv.map.has('fail:9.9.9.9')).toBe(false);
  });

  it('accepts a same-origin Origin', async () => {
    const req = post('/api/unlock', { code: CODE });
    req.headers.set('Origin', 'https://site.test');
    expect((await unlock(ctx(req))).status).toBe(200);
  });

  it('answers 415 for a non-JSON content type', async () => {
    const req = new Request('https://site.test/api/unlock', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '9.9.9.9', 'Content-Type': 'text/plain' },
      body: JSON.stringify({ code: CODE }),
    });
    const res = await unlock(ctx(req));
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: 'unsupported-media-type' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  it('still signs in with empty files when GitHub fails', async () => {
    fetchMock.mockResolvedValue(new Response('boom', { status: 500 }));
    const res = await unlock(ctx(post('/api/unlock', { code: CODE })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: 'Sam', version: null, files: [] });
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('GET /api/session', () => {
  it('returns the gate body for a valid session', async () => {
    const cookie = await signIn();
    const res = await session(ctx(withCookie('/api/session', cookie)));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(((await res.json()) as { name: string }).name).toBe('Sam');
  });

  it('answers 401 without a cookie or after the code is deleted', async () => {
    const cookie = await signIn();
    const none = await session(ctx(new Request('https://site.test/api/session')));
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ error: 'signed-out' });
    await kv.delete(`code:${CODE}`);
    expect((await session(ctx(withCookie('/api/session', cookie)))).status).toBe(401);
  });
});

describe('POST /api/lock', () => {
  it('clears the cookie with 204', async () => {
    const res = await lock(ctx(post('/api/lock', '')));
    expect(res.status).toBe(204);
    expect(res.headers.get('Set-Cookie')).toContain('Max-Age=0');
  });

  it('refuses a cross-site Origin with 403 and no cookie change', async () => {
    const req = post('/api/lock', '');
    req.headers.set('Origin', 'https://evil.test');
    const res = await lock(ctx(req));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'forbidden' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Set-Cookie')).toBeNull();
  });

  it('accepts a same-origin Origin', async () => {
    const req = post('/api/lock', '');
    req.headers.set('Origin', 'https://site.test');
    expect((await lock(ctx(req))).status).toBe(204);
  });
});

describe('GET /api/version', () => {
  it('returns only the version', async () => {
    const res = await version(ctx(new Request('https://site.test/api/version')));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ version: '0.1.0' });
  });

  it('answers 503 with no complete release', async () => {
    githubOk([{ tag_name: 'v0.2.0', draft: false, prerelease: false, assets: [{ id: 1, name: 'x.dmg', size: 1 }] }]);
    const res = await version(ctx(new Request('https://site.test/api/version')));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'not-ready' });
    expect(JSON.stringify(errorSpy.mock.calls)).toContain('no release with both installers');
  });
});

describe('GET /api/download/:platform', () => {
  const get = (cookie: string, platform: string) =>
    download(ctx(withCookie(`/api/download/${platform}`, cookie), { platform }));

  it('redirects to the signed address and records the download', async () => {
    const cookie = await signIn();
    const res = await get(cookie, 'mac');
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(LOCATION);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(JSON.parse((await kv.get(`use:${CODE}`))!).downloads).toBe(1);
    const assetCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/assets/'))!;
    expect(String(assetCall[0])).toContain('/assets/11');
    await get(cookie, 'windows');
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/assets/22'))).toBe(true);
    expect(JSON.parse((await kv.get(`use:${CODE}`))!).downloads).toBe(2);
  });

  it('answers a 401 page, with no asset request, once the code is deleted', async () => {
    const cookie = await signIn();
    await kv.delete(`code:${CODE}`);
    fetchMock.mockClear();
    const res = await get(cookie, 'mac');
    expect(res.status).toBe(401);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    expect(res.headers.get('Location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers a 503 page when no release is complete', async () => {
    const cookie = await signIn();
    resetReleaseCache();
    githubOk([]);
    const res = await get(cookie, 'mac');
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("The downloads aren&#39;t ready yet. Please try again later.");
  });

  it('answers 503 and logs when GitHub says 401, without leaking the token', async () => {
    const cookie = await signIn();
    resetReleaseCache();
    fetchMock.mockResolvedValue(new Response(`{"message":"Bad credentials ${TOKEN}"}`, { status: 401 }));
    const res = await get(cookie, 'mac');
    expect(res.status).toBe(503);
    const body = await res.text();
    expect(body).not.toContain(TOKEN);
    expect(body).not.toContain('Bad credentials');
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TOKEN);
    expect(await kv.get(`use:${CODE}`)).toBeNull();
  });

  it('still redirects when recording the download fails', async () => {
    const cookie = await signIn();
    kv.put = async () => {
      throw new Error('KV PUT failed: 429');
    };
    const res = await get(cookie, 'mac');
    await Promise.all(pending);
    expect(res.status).toBe(302);
    expect(res.headers.get('Location')).toBe(LOCATION);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('logs when no release has both installers', async () => {
    const cookie = await signIn();
    resetReleaseCache();
    githubOk([]);
    await get(cookie, 'mac');
    expect(JSON.stringify(errorSpy.mock.calls)).toContain('no release with both installers');
  });

  it('answers 404 for another platform', async () => {
    const cookie = await signIn();
    expect((await get(cookie, 'linux')).status).toBe(404);
  });
});
