import { beforeEach, describe, expect, it } from 'vitest';
import {
  ReleaseError,
  assetRedirect,
  getReadyRelease,
  pickRelease,
  resetReleaseCache,
  type GitHubRelease,
} from '../../functions/_lib/releases';
import type { Env } from '../../functions/_lib/env';

const TOKEN = 'ghp_secret_token_value';
const env = {
  TESTERS: {},
  GITHUB_TOKEN: TOKEN,
  SESSION_KEY: 'k',
  APP_REPO: 'ariffrahimin/roll20-map-maker',
} as unknown as Env;

function rel(tag: string, names: string[], extra: Partial<GitHubRelease> = {}): GitHubRelease {
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    assets: names.map((name, i) => ({ id: i + 1, name, size: 100 + i })),
    ...extra,
  };
}

const complete = (v: string) => [
  `Map Maker_${v}_universal.dmg`,
  `Map Maker_${v}_x64-setup.exe`,
  `Map Maker_${v}_x64_en-US.msi`,
];

interface Call {
  url: string;
  init?: RequestInit;
}

function fakeFetch(respond: () => Response) {
  const calls: Call[] = [];
  const impl = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { calls, impl };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

beforeEach(() => resetReleaseCache());

describe('GitHub request timeouts', () => {
  it('passes an abort signal on the release list and the asset request', async () => {
    const list = fakeFetch(() => json([rel('v0.1.0', complete('0.1.0'))]));
    await getReadyRelease(env, list.impl, 0);
    expect(list.calls[0].init?.signal).toBeInstanceOf(AbortSignal);
    const asset = fakeFetch(() => new Response(null, { status: 302, headers: { Location: 'https://x.test/a' } }));
    await assetRedirect(env, 1, asset.impl);
    expect(asset.calls[0].init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('turns an abort into a ReleaseError', async () => {
    const impl = (async () => {
      throw new DOMException('timed out', 'TimeoutError');
    }) as unknown as typeof fetch;
    await expect(getReadyRelease(env, impl, 0)).rejects.toThrow(/network error/);
  });
});

describe('pickRelease', () => {
  it('skips drafts and prereleases', () => {
    const picked = pickRelease([
      rel('v0.3.0', complete('0.3.0'), { draft: true }),
      rel('v0.2.0', complete('0.2.0'), { prerelease: true }),
      rel('v0.1.0', complete('0.1.0')),
    ]);
    expect(picked?.version).toBe('0.1.0');
  });

  it('picks the newest complete release with both installers', () => {
    const picked = pickRelease([rel('v0.2.0', complete('0.2.0')), rel('v0.1.0', complete('0.1.0'))]);
    expect(picked?.version).toBe('0.2.0');
    expect(picked?.mac.name).toBe('Map Maker_0.2.0_universal.dmg');
    expect(picked?.windows.name).toBe('Map Maker_0.2.0_x64-setup.exe');
    expect(picked?.mac).toEqual({ id: 1, name: 'Map Maker_0.2.0_universal.dmg', size: 100 });
  });

  it('falls back to the previous release while the newest is still building', () => {
    const picked = pickRelease([
      rel('v0.1.1', ['Map Maker_0.1.1_universal.dmg']),
      rel('v0.1.0', complete('0.1.0')),
    ]);
    expect(picked?.version).toBe('0.1.0');
  });

  it('ignores the msi when the exe is missing', () => {
    expect(
      pickRelease([rel('v0.1.0', ['Map Maker_0.1.0_universal.dmg', 'Map Maker_0.1.0_x64_en-US.msi'])]),
    ).toBeNull();
  });

  it('returns null for no releases or none complete', () => {
    expect(pickRelease([])).toBeNull();
    expect(pickRelease([rel('v0.1.0', ['x.dmg'])])).toBeNull();
  });

  it('strips a leading v from the tag', () => {
    expect(pickRelease([rel('v0.1.0', complete('0.1.0'))])?.version).toBe('0.1.0');
    expect(pickRelease([rel('0.1.0', complete('0.1.0'))])?.version).toBe('0.1.0');
  });
});

describe('getReadyRelease', () => {
  it('requests the release list with the required headers', async () => {
    const f = fakeFetch(() => json([rel('v0.1.0', complete('0.1.0'))]));
    const r = await getReadyRelease(env, f.impl, 0);
    expect(r?.version).toBe('0.1.0');
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(
      'https://api.github.com/repos/ariffrahimin/roll20-map-maker/releases?per_page=10',
    );
    const h = new Headers(f.calls[0].init?.headers);
    expect(h.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(h.get('user-agent')).toBe('map-maker-site');
    expect(h.get('x-github-api-version')).toBe('2022-11-28');
  });

  it('caches for five minutes', async () => {
    const f = fakeFetch(() => json([rel('v0.1.0', complete('0.1.0'))]));
    await getReadyRelease(env, f.impl, 0);
    await getReadyRelease(env, f.impl, 299_000);
    expect(f.calls).toHaveLength(1);
    await getReadyRelease(env, f.impl, 301_000);
    expect(f.calls).toHaveLength(2);
  });

  it('caches a null result too', async () => {
    const f = fakeFetch(() => json([]));
    expect(await getReadyRelease(env, f.impl, 0)).toBeNull();
    expect(await getReadyRelease(env, f.impl, 1000)).toBeNull();
    expect(f.calls).toHaveLength(1);
  });

  for (const status of [401, 500]) {
    it(`throws ReleaseError naming ${status} without the token, and does not cache`, async () => {
      const f = fakeFetch(() => new Response(`bad ${TOKEN}`, { status }));
      const err = await getReadyRelease(env, f.impl, 0).catch((e) => e);
      expect(err).toBeInstanceOf(ReleaseError);
      expect(err.message).toContain(String(status));
      expect(err.message).not.toContain(TOKEN);
      await getReadyRelease(env, f.impl, 1000).catch(() => undefined);
      expect(f.calls).toHaveLength(2);
    });
  }
});

describe('assetRedirect', () => {
  it('returns the Location of the 302', async () => {
    const f = fakeFetch(
      () => new Response(null, { status: 302, headers: { Location: 'https://signed.example/x' } }),
    );
    expect(await assetRedirect(env, 42, f.impl)).toBe('https://signed.example/x');
    expect(f.calls[0].url).toBe(
      'https://api.github.com/repos/ariffrahimin/roll20-map-maker/releases/assets/42',
    );
    const h = new Headers(f.calls[0].init?.headers);
    expect(h.get('accept')).toBe('application/octet-stream');
    expect(h.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(h.get('user-agent')).toBe('map-maker-site');
    expect(h.get('x-github-api-version')).toBe('2022-11-28');
    expect(f.calls[0].init?.redirect).toBe('manual');
  });

  it('throws ReleaseError on 404', async () => {
    const f = fakeFetch(() => new Response('nope', { status: 404 }));
    const err = await assetRedirect(env, 42, f.impl).catch((e) => e);
    expect(err).toBeInstanceOf(ReleaseError);
    expect(err.message).toContain('404');
    expect(err.message).not.toContain(TOKEN);
  });

  it('throws ReleaseError on a 302 without Location', async () => {
    const f = fakeFetch(() => new Response(null, { status: 302 }));
    await expect(assetRedirect(env, 42, f.impl)).rejects.toBeInstanceOf(ReleaseError);
  });
});
