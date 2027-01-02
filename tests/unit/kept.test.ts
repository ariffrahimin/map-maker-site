import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { T0, answer, world, type Asked } from './my';

beforeEach(() => { vi.useFakeTimers({ now: T0, toFake: ['Date'] }); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const KEPT = '/api/my/kept', ROOM = `room-${'00000000-0000-4000-8000-000000000001'}.battlemap`, at = (key: string) => `${KEPT}/${key}`;
type Ask = (path: string, asked?: Asked) => Promise<Response>;
const put = async (ask: Ask, key: string, text: string | Uint8Array) => answer(await ask(at(key), { method: 'PUT', body: text as BodyInit })) as Promise<[number, { revision: string; error?: string }]>;

it('keeps rooms and settings, and no other names', async () => {
  const w = await world(), a = await w.join('a'), b = await w.join('b');
  const [, { revision }] = await put(a, 'settings.json', '{"a":1}');
  expect(revision).toMatch(/^[\w-]{22}$/);
  const [, room] = await put(a, ROOM, 'room');
  expect(await answer(await a(KEPT))).toEqual([200, { items: [{ key: ROOM, size: 4, revision: room.revision }, { key: 'settings.json', size: 7, revision }] }]);
  const res = await a(at(ROOM));
  expect([await res.text(), res.headers.get('X-Revision'), res.headers.get('Content-Type'), res.headers.get('X-Content-Type-Options')]).toEqual(['room', room.revision, 'application/octet-stream', 'nosniff']);
  for (const key of ['..%2Fx', 'autosave.mapproject', 'room-.battlemap', 'room-1.battlemap', 'settings.json2', 'constructor']) expect([key, (await put(a, key, 'x'))[0]]).toEqual([key, 404]);
  expect([(await b(at(ROOM))).status, await answer(await b(KEPT))]).toEqual([404, [200, { items: [] }]]);
});

it('takes the last one written, and lets go of the one before', async () => {
  const w = await world(), a = await w.join('a');
  const [, one] = await put(a, ROOM, 'one'), [, two] = await put(a, ROOM, 'two!');
  expect(one.revision).not.toBe(two.revision);
  expect([await (await a(at(ROOM))).text(), w.bucket.files.size, await w.rows('SELECT bytes FROM accounts')]).toEqual(['two!', 1, [{ bytes: 4 }]]);
  await Promise.all([put(a, ROOM, 'three'), put(a, ROOM, 'four')]);
  expect(w.bucket.files.size).toBe(1);
  expect(await answer(await a(at(ROOM), { method: 'DELETE' }))).toEqual([200, {}]);
  expect(await answer(await a(at(ROOM), { method: 'DELETE' }))).toEqual([200, {}]);
  expect([(await a(at(ROOM))).status, w.bucket.files.size]).toEqual([404, 0]);
});

it('has a limit, which settings are too small to meet', async () => {
  const w = await world(), a = await w.join('a');
  await put(a, ROOM, 'x'.repeat(100));
  await w.db.prepare('UPDATE accounts SET bytes = 100000000').run();
  expect(await put(a, ROOM, 'x'.repeat(101))).toEqual([507, { error: 'space' }]);
  expect((await put(a, ROOM, 'x'.repeat(90)))[0]).toBe(200);
  expect((await put(a, 'settings.json', '{}'))[0]).toBe(200);
  expect(await put(a, 'settings.json', 'x'.repeat(100_001))).toEqual([413, { error: 'large' }]);
  expect(await put(a, ROOM, new Uint8Array(10_000_001))).toEqual([413, { error: 'large' }]);
});
