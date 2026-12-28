import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../functions/_lib/env';
import { resetReleaseCache } from '../../functions/_lib/releases';
import { onRequestGet as version } from '../../functions/api/version';
import { onRequestGet as download } from '../../functions/api/download/[platform]';

const TOKEN = 'ghp_secret_token_value';
const LOCATION = 'https://objects.example/signed-installer';
const NOT_READY = "The downloads aren&#39;t ready right now. Please try again in a few minutes.";
const env: Env = { GITHUB_TOKEN: TOKEN, APP_REPO: 'o/r' };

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

const ctx = (path: string, params: Record<string, string> = {}, headers: Record<string, string> = {}) =>
  ({ request: new Request(`https://site.test${path}`, { headers }), env, params }) as unknown as Parameters<typeof version>[0];

beforeEach(() => {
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

describe('GET /api/version', () => {
  it('gives the version and both sizes', async () => {
    const res = await version(ctx('/api/version'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      version: '0.1.0',
      files: [{ platform: 'mac', sizeBytes: 1000 }, { platform: 'windows', sizeBytes: 2000 }],
    });
  });

  it('answers 503 with no complete release', async () => {
    githubOk([{ tag_name: 'v0.2.0', draft: false, prerelease: false, assets: [{ id: 1, name: 'x.dmg', size: 1 }] }]);
    const res = await version(ctx('/api/version'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'not-ready' });
    expect(JSON.stringify(errorSpy.mock.calls)).toContain('no release with both installers');
  });
});

describe('GET /api/download/:platform', () => {
  const get = (platform: string, headers: Record<string, string> = {}) =>
    download(ctx(`/api/download/${platform}`, { platform }, headers));

  it('sends anyone to the file, without a cookie', async () => {
    for (const [platform, id] of [['mac', '11'], ['windows', '22']]) {
      const res = await get(platform);
      expect(res.status).toBe(302);
      expect(res.headers.get('Location')).toBe(LOCATION);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(String(fetchMock.mock.calls.at(-1)![0])).toContain(`/assets/${id}`);
    }
  });

  it('ignores an old session cookie', async () => {
    expect((await get('mac', { Cookie: 'mm_session=junk' })).status).toBe(302);
  });

  it('answers a page that says so when no release is complete', async () => {
    githubOk([]);
    const res = await get('mac');
    expect(res.status).toBe(503);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    const body = await res.text();
    expect(body).toContain(NOT_READY);
    expect(body).toContain('href="/download/"');
    expect(JSON.stringify(errorSpy.mock.calls)).toContain('no release with both installers');
  });

  it('says so when GitHub fails, without leaking the token', async () => {
    fetchMock.mockImplementation(async () => new Response(`{"message":"Bad credentials ${TOKEN}"}`, { status: 401 }));
    const res = await get('mac');
    expect(res.status).toBe(503);
    const body = await res.text();
    expect(body).toContain(NOT_READY);
    expect(body).not.toContain(TOKEN);
    expect(body).not.toContain('Bad credentials');
    expect(errorSpy).toHaveBeenCalled();
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TOKEN);
  });

  it('answers 404 for another platform, with the way back', async () => {
    const res = await get('linux');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('href="/download/"');
  });
});
