import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../functions/_lib/env';
import { resetReleaseCache } from '../../functions/_lib/releases';
import { onRequestGet as guide } from '../../functions/guide';

const env: Env = { GITHUB_TOKEN: 'ghp_x', APP_REPO: 'o/r' };
let fetchMock: ReturnType<typeof vi.fn>;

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

function ctx(request: Request) {
  return { request, env, params: {} } as unknown as Parameters<typeof guide>[0];
}

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify(releases), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  resetReleaseCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /guide', () => {
  it('serves the guide with the release version and checkboxes', async () => {
    const res = await guide(ctx(new Request('https://site.test/guide')));
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/html');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const html = await res.text();
    expect(html).toContain('Map Maker tester guide');
    expect(html).toContain('Discord server');
    expect(html).toContain('version 0.1.0');
    expect(html).not.toContain('{{version}}');
    expect(html).toMatch(/<input[^>]*type="checkbox"/);
  });

  it('says "test build" when no release is ready', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify([]), { status: 200 }));
    const html = await (await guide(ctx(new Request('https://site.test/guide')))).text();
    expect(html).toContain('version test build');
    expect(html).not.toContain('{{version}}');
  });

  it('inserts a hostile version tag as escaped literal text', async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify([{ ...releases[0], tag_name: 'v<b>$&</b>' }]), { status: 200 }),
    );
    const html = await (await guide(ctx(new Request('https://site.test/guide')))).text();
    expect(html).toContain('version &lt;b&gt;$&amp;&lt;/b&gt;');
    expect(html).not.toContain('<b>$&</b>');
  });

  it('still serves the guide, and logs, when GitHub fails', async () => {
    fetchMock.mockImplementation(async () => new Response('nope', { status: 500 }));
    const res = await guide(ctx(new Request('https://site.test/guide')));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('version test build');
    expect(console.error).toHaveBeenCalled();
  });
});

describe('guide source', () => {
  it('is not shipped as a static file', () => {
    expect(existsSync('public/tester-guide.md')).toBe(false);
    if (existsSync('dist')) expect(existsSync('dist/tester-guide.md')).toBe(false);
    expect(existsSync('public/content/tester-guide.md')).toBe(false);
  });
});
