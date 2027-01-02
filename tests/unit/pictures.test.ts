import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { T0, answer, world, type Asked } from './my';

beforeEach(() => { vi.useFakeTimers({ now: T0, toFake: ['Date'] }); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const HEADS = { png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], webp: [...new TextEncoder().encode('RIFF1234WEBP')], jpeg: [0xff, 0xd8, 0xff, 0xe0] };
const picture = (type: keyof typeof HEADS, size = 50, fill = 1) => { const b = new Uint8Array(size).fill(fill); b.set(HEADS[type]); return b; };
const hashOf = (b: Uint8Array) => createHash('sha256').update(b).digest('hex'), at = (h: string) => `/api/my/pictures/${h}`;
type Ask = (path: string, asked?: Asked) => Promise<Response>;
const put = (ask: Ask, b: Uint8Array, h = hashOf(b)) => ask(at(h), { method: 'PUT', body: b as BodyInit });

it('keeps a picture that is what its name says', async () => {
  const w = await world(), a = await w.join('a');
  for (const type of ['png', 'webp', 'jpeg'] as const) {
    const b = picture(type);
    expect(await answer(await put(a, b))).toEqual([200, {}]);
    const res = await a(at(hashOf(b)));
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(b);
    expect(Object.fromEntries(['Content-Type', 'Cache-Control', 'ETag', 'X-Content-Type-Options', 'Content-Security-Policy'].map((h) => [h, res.headers.get(h)]))).toEqual({
      'Content-Type': `image/${type}`, 'Cache-Control': 'private, no-cache', ETag: `"${hashOf(b)}"`, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox',
    });
  }
  const again = vi.spyOn(w.bucket, 'put');
  expect((await put(a, picture('png'))).status).toBe(200);
  expect([again.mock.calls.length, w.bucket.files.size, await w.rows('SELECT bytes FROM accounts')]).toEqual([0, 3, [{ bytes: 150 }]]);
});

it('keeps one when the same comes twice at once', async () => {
  const w = await world(), a = await w.join('a'), b = picture('png');
  expect((await Promise.all([put(a, b), put(a, b)])).map((r) => r.status)).toEqual([200, 200]);
  expect([w.bucket.files.size, await w.rows('SELECT bytes FROM accounts')]).toEqual([1, [{ bytes: 50 }]]);
});

it("refuses one that isn't", async () => {
  const w = await world(), a = await w.join('a'), svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
  expect(await answer(await put(a, picture('png'), hashOf(svg)))).toEqual([400, { error: 'bad' }]);
  expect(await answer(await put(a, svg))).toEqual([415, { error: 'kind' }]);
  expect((await put(a, new Uint8Array(0))).status).toBe(415);
  expect(await answer(await put(a, picture('png', 15_000_001)))).toEqual([413, { error: 'large' }]);
  for (const h of ['x', hashOf(svg).toUpperCase(), '..%2Fa']) expect((await put(a, picture('png'), h)).status).toBe(404);
  expect([await w.rows('SELECT * FROM pictures'), w.bucket.files.size]).toEqual([[], 0]);
  expect((await put(a, picture('png', 15_000_000))).status).toBe(200);
});

it('refuses a new picture when the space is full, and serves the old ones', async () => {
  const w = await world(), a = await w.join('a'), old = picture('png');
  await put(a, old);
  await w.db.prepare('UPDATE accounts SET bytes = 99999940').run();
  expect(await answer(await put(a, picture('webp', 61)))).toEqual([507, { error: 'space' }]);
  expect((await put(a, old)).status).toBe(200);
  expect((await a(at(hashOf(old)))).status).toBe(200);
  // Two that fit one by one, but not together.
  expect((await Promise.all([put(a, picture('webp', 40)), put(a, picture('webp', 40, 2))])).map((r) => r.status).sort()).toEqual([200, 507]);
  expect(w.bucket.files.size).toBe(2);
});

it("asks again before showing a picture from the browser's store", async () => {
  const w = await world(), a = await w.join('a'), b = await w.join('b'), p = picture('png'), headers = { 'If-None-Match': `"${hashOf(p)}"` };
  await put(a, p);
  const res = await a(at(hashOf(p)), { headers });
  expect([res.status, await res.text()]).toEqual([304, '']);
  expect((await b(at(hashOf(p)), { headers })).status).toBe(404);
  expect((await w.call(at(hashOf(p)), { headers })).status).toBe(401);
});
