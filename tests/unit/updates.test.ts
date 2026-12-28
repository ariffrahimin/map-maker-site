import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../functions/_lib/env';
import { resetReleaseCache, type GitHubRelease } from '../../functions/_lib/releases';
import { resetUpdateCache, updateAsset } from '../../functions/_lib/updates';
import { onRequestGet as update } from '../../functions/api/update/index';
import { onRequestGet as file } from '../../functions/api/update/[version]/[system]';

const TOKEN = 'ghp_secret_token_value';
const env: Env = { GITHUB_TOKEN: TOKEN, APP_REPO: 'o/r' };
const MAC = 'Map.Maker_universal.app.tar.gz', windowsFile = (v: string) => `Map.Maker_${v}_x64-setup.exe`;

/** latest.json as the installers' build writes it. */
const latest = (v: string) => {
  const at = `https://github.com/o/r/releases/download/v${v}/`;
  const mac = { signature: `mac-${v}`, url: at + MAC }, windows = { signature: `windows-${v}`, url: at + windowsFile(v) };
  return {
    version: v, notes: `What's new in ${v}.\n\nMore.`, pub_date: '2026-12-27T21:06:16.351Z',
    platforms: { 'darwin-aarch64': mac, 'darwin-x86_64': mac, 'darwin-aarch64-app': mac, 'darwin-x86_64-app': mac, 'windows-x86_64': windows, 'windows-x86_64-nsis': windows } as Record<string, { signature: string; url: string }>,
  };
};
type Latest = ReturnType<typeof latest>;

let nextId = 1;
/** What the signed addresses give, by asset id. */
let files: Map<number, () => Response>;
function release(v: string, manifest: unknown = latest(v), extra: Partial<GitHubRelease> = {}): GitHubRelease {
  const asset = (name: string, body?: unknown) => {
    const id = nextId++;
    if (body !== undefined) files.set(id, () => new Response(typeof body === 'string' ? body : JSON.stringify(body)));
    return { id, name, size: 100 };
  };
  return {
    tag_name: `v${v}`, draft: false, prerelease: false,
    assets: [asset(`Map.Maker_${v}_universal.dmg`), asset(windowsFile(v)), asset(`${windowsFile(v)}.sig`), asset(MAC), asset(`${MAC}.sig`), ...(manifest === null ? [] : [asset('latest.json', manifest)])],
    ...extra,
  };
}
const without = (v: string, gone: (key: string) => boolean): Latest => {
  const l = latest(v);
  for (const key of Object.keys(l.platforms)) if (gone(key)) delete l.platforms[key];
  return l;
};

let fetchMock: ReturnType<typeof vi.fn>;
let errorSpy: ReturnType<typeof vi.spyOn>;
const github = (list: () => Response | Promise<Response>) => fetchMock.mockImplementation(async (at: string) => {
  const url = new URL(at);
  if (url.host === 'signed.test') return files.get(Number(url.pathname.slice(1)))!();
  if (url.pathname.includes('/releases/assets/')) return new Response(null, { status: 302, headers: { Location: `https://signed.test/${url.pathname.split('/').pop()}?key=hidden` } });
  return list();
});
const has = (...releases: GitHubRelease[]) => github(() => new Response(JSON.stringify(releases)));

const ctx = (path: string, params: Record<string, string> = {}) =>
  ({ request: new Request(`https://site.test${path}`), env, params }) as unknown as Parameters<typeof file>[0];
const ask = () => update(ctx('/api/update'));
const askFile = (version: string, system: string) => file(ctx(`/api/update/${version}/${system}`, { version, system }));
const offered = async () => ((await (await ask()).json()) as Latest).version;

beforeEach(() => {
  nextId = 1;
  files = new Map();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  resetReleaseCache();
  resetUpdateCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/update', () => {
  it("gives GitHub's file with our addresses", async () => {
    has(release('0.10.0'), release('0.9.0'));
    const res = await ask(), got = (await res.json()) as Latest, theirs = latest('0.10.0');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(got).toEqual({
      ...theirs,
      platforms: Object.fromEntries(Object.entries(theirs.platforms).map(([key, p]) => [key, { signature: p.signature, url: `https://site.test/api/update/0.10.0/${key.startsWith('windows') ? 'windows' : 'mac'}` }])),
    });
  });

  it('offers the release before while the newest is building', async () => {
    for (const building of [without('0.10.1', (k) => k.startsWith('darwin')), without('0.10.1', (k) => k.startsWith('windows')), null]) {
      resetReleaseCache();
      has(release('0.10.1', building), release('0.10.0'));
      expect(await offered()).toBe('0.10.0');
    }
  });

  it('passes over drafts and pre-releases', async () => {
    has(release('0.12.0', latest('0.12.0'), { draft: true }), release('0.11.0', latest('0.11.0'), { prerelease: true }), release('0.10.0'));
    expect(await offered()).toBe('0.10.0');
  });

  it.each<[string, (l: Latest) => void]>([
    ['one kind of Mac is missing', (l) => void delete l.platforms['darwin-x86_64']],
    ['a signature is missing', (l) => void (l.platforms['windows-x86_64'].signature = '')],
    ['a file is another than the one handed out', (l) => void (l.platforms['windows-x86_64'].url += '.old')],
    ['it is about another version', (l) => void (l.version = '0.9.9')],
  ])('needs a whole release: %s', async (_, spoil) => {
    const l = latest('0.10.1');
    spoil(l);
    has(release('0.10.1', l), release('0.10.0'));
    expect(await offered()).toBe('0.10.0');
  });

  it('takes the file anew once the build has written it again', async () => {
    has(release('0.10.1', without('0.10.1', (k) => k.startsWith('darwin'))), release('0.10.0'));
    expect(await offered()).toBe('0.10.0');
    resetReleaseCache(); // five minutes later
    has(release('0.10.1'), release('0.10.0'));
    expect(await offered()).toBe('0.10.1');
  });

  it('asks GitHub once for many apps', async () => {
    has(release('0.10.0'));
    await ask();
    const calls = fetchMock.mock.calls.length;
    await ask();
    expect(fetchMock.mock.calls.length).toBe(calls);
  });

  // The app goes on to GitHub itself only when this is no success.
  it.each<[string, () => void]>([
    ['GitHub has a fault', () => github(() => new Response(`bad ${TOKEN}`, { status: 500 }))],
    ['the token is no longer good', () => github(() => new Response('', { status: 401 }))],
    ['the list is no list', () => github(() => new Response('<p>Hello'))],
    ['nothing answers', () => github(() => { throw new TypeError(`failed ${TOKEN}`); })],
    ['there is no whole release', () => has(release('0.10.0', null))],
    ['the file is gone', () => { has(release('0.10.0')); files.set(6, () => new Response('gone', { status: 404 })); }],
    ['the file is a page', () => has(release('0.10.0', '<!DOCTYPE html><p>Hello'))],
  ])('answers 503 when %s', async (_, wrong) => {
    wrong();
    const res = await ask();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'not-ready' });
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(errorSpy).toHaveBeenCalled();
    expect(logged).not.toContain(TOKEN);
    expect(logged).not.toContain('hidden');
  });

  it('shows the token to GitHub only', async () => {
    has(release('0.10.0'));
    await ask();
    for (const [at, init] of fetchMock.mock.calls) {
      const token = new Headers(init?.headers).get('authorization');
      expect(token).toBe(new URL(at).host === 'api.github.com' ? `Bearer ${TOKEN}` : null);
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
    expect(fetchMock.mock.calls.some(([at]) => new URL(at).host === 'signed.test')).toBe(true);
  });
});

describe('GET /api/update/:version/:system', () => {
  it.each([['windows', 8], ['mac', 10]])('sends the app on to the file for %s, also of an older release', async (system, id) => {
    has(release('0.10.1'), release('0.10.0'));
    const res = await askFile('0.10.0', system);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`https://signed.test/${id}?key=hidden`);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it.each([['0.10.0', 'linux'], ['9.9.9', 'windows'], ['x', 'windows'], ['0.11.0', 'mac']])('has nothing at %s/%s', async (version, system) => {
    has(release('0.11.0', latest('0.11.0'), { draft: true }), release('0.10.0'));
    expect((await askFile(version, system)).status).toBe(404);
  });

  it('answers 503 when GitHub fails', async () => {
    github(() => new Response(`bad ${TOKEN}`, { status: 500 }));
    expect((await askFile('0.10.0', 'mac')).status).toBe(503);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(TOKEN);
  });
});

it('knows the files the updater installs', () => {
  const r = release('0.10.0');
  expect(updateAsset(r, 'windows')?.name).toBe('Map.Maker_0.10.0_x64-setup.exe');
  expect(updateAsset(r, 'mac')?.name).toBe('Map.Maker_universal.app.tar.gz');
  expect(updateAsset({ ...r, assets: [] }, 'mac')).toBeNull();
});
