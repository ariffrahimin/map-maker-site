import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY, T0, answer, world, type Asked, type World } from './my';

beforeEach(() => { vi.useFakeTimers({ now: T0, toFake: ['Date'] }); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

type Ask = (path: string, asked?: Asked) => Promise<Response>;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, rev = (n: number) => String(n).padStart(22, 'r'), hash = (n: number) => String(n).padStart(64, '0');
const LIST = '/api/my/projects', at = (n: number) => `${LIST}/${id(n)}`;
const zip = (text: string, size = 0) => { const b = new Uint8Array(Math.max(size, text.length + 2)); b.set(new TextEncoder().encode(`PK${text}`)); return b; };
const frame = (label: unknown, file: Uint8Array) => new Blob([typeof label === 'string' ? label : JSON.stringify(label), '\n', file as BlobPart]);
const NEW = [''];
const save = (ask: Ask, n: number, from: string[], revision: string, { name = 'Inn', maps = 1, uses = [] as string[], file = zip(revision) } = {}) =>
  ask(at(n), { method: 'PUT', body: frame({ from, revision, name, maps, uses }, file) });
const bytesOf = async (ask: Ask, n: number) => new TextDecoder().decode(await (await ask(at(n))).arrayBuffer());
const list = async (ask: Ask) => ((await (await ask(LIST)).json()) as { projects: Record<string, unknown>[] }).projects;
const picture = async (w: World, account: string, h: string, size = 5) => {
  w.bucket.files.set(`${account}/pic${h}`, new Uint8Array(size));
  await w.db.prepare("INSERT INTO pictures VALUES (?, ?, ?, 'png', ?)").bind(account, h, size, `${account}/pic${h}`).run();
};

it('stores a project and gives it back', async () => {
  const w = await world(), a = await w.join('a'), file = zip('one', 3000);
  expect(await answer(await save(a, 1, NEW, rev(1), { name: ' The  Inn ', maps: 3, file }))).toEqual([200, { revision: rev(1), edited: T0, lacking: [] }]);
  const res = await a(at(1));
  expect([res.status, res.headers.get('X-Revision'), res.headers.get('X-Name'), res.headers.get('Cache-Control')]).toEqual([200, rev(1), 'The%20Inn', 'no-store']);
  expect(new Uint8Array(await res.arrayBuffer())).toEqual(file);
  expect(await answer(await a(LIST))).toEqual([200, { now: T0, projects: [{ id: id(1), name: 'The Inn', maps: 3, size: 3002, edited: T0, revision: rev(1), deleted: null }] }]);
});

it('lists the newest first', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  vi.setSystemTime(T0 + 1);
  await save(a, 2, NEW, rev(2));
  vi.setSystemTime(T0 + 2);
  await save(a, 1, [rev(1)], rev(3));
  expect((await list(a)).map((p) => p.id)).toEqual([id(1), id(2)]);
});

it('goes on from the last revision', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  expect((await save(a, 1, [rev(1)], rev(2))).status).toBe(200);
  expect([await bytesOf(a, 1), w.bucket.files.size]).toEqual([`PK${rev(2)}`, 1]);
});

it("doesn't overwrite a newer one", async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  await save(a, 1, [rev(1)], rev(2));
  expect(await answer(await save(a, 1, [rev(1)], rev(3)))).toEqual([409, { error: 'newer', revision: rev(2), edited: T0 }]);
  expect(await answer(await save(a, 1, NEW, rev(3)))).toMatchObject([409, { error: 'newer' }]);
  expect([await bytesOf(a, 1), w.bucket.files.size]).toEqual([`PK${rev(2)}`, 1]);
});

it('knows its own save whose answer was lost', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  await save(a, 1, [rev(1)], rev(2));
  expect((await save(a, 1, [rev(1), rev(2)], rev(3))).status).toBe(200);
  await save(a, 2, NEW, rev(1));
  expect((await save(a, 2, ['', rev(1)], rev(2))).status).toBe(200); // the first one arrived
  expect((await save(a, 3, ['', rev(1)], rev(2))).status).toBe(200); // it never did
});

it('refuses a save that comes late', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  await save(a, 1, [rev(1), rev(2)], rev(3));
  expect((await save(a, 1, [rev(1)], rev(2))).status).toBe(409);
  expect(await bytesOf(a, 1)).toBe(`PK${rev(3)}`);
});

it('lets one of two saves at the same moment win', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  const both = await Promise.all([save(a, 1, [rev(1)], rev(2)), save(a, 1, [rev(1)], rev(3))]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  const won = both[0].status === 200 ? rev(2) : rev(3);
  expect([await bytesOf(a, 1), w.bucket.files.size, (await list(a))[0].revision]).toEqual([`PK${won}`, 1, won]);
  const first = await Promise.all([save(a, 2, NEW, rev(2)), save(a, 2, NEW, rev(3))]);
  expect([first.map((r) => r.status).sort(), w.bucket.files.size]).toEqual([[200, 409], 2]);
});

it("doesn't take its own slow save for another window's", async () => {
  const w = await world(), a = await w.join('a'), put = w.bucket.put;
  /** `next` has read the list already when `slow` arrives and is stored. */
  const meet = async (slow: () => Promise<Response>, next: () => Promise<Response>) => {
    w.bucket.put = (async (...args: Parameters<typeof put>) => { w.bucket.put = put; expect((await slow()).status).toBe(200); return put(...args); }) as never;
    return (await next()).status;
  };
  expect(await meet(() => save(a, 1, NEW, rev(1)), () => save(a, 1, ['', rev(1)], rev(2)))).toBe(200);
  expect(await meet(() => save(a, 1, [rev(2)], rev(3)), () => save(a, 1, [rev(2), rev(3)], rev(4)))).toBe(200);
  expect(await meet(() => save(a, 1, [rev(4)], rev(5)), () => save(a, 1, [rev(4)], rev(6)))).toBe(409); // another window's
  expect([await bytesOf(a, 1), w.bucket.files.size]).toEqual([`PK${rev(5)}`, 1]);
});

it('creates once when asked twice', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1), { uses: [hash(1)] });
  expect(await answer(await save(a, 1, NEW, rev(1), { uses: [hash(1)] }))).toEqual([200, { revision: rev(1), edited: T0, lacking: [hash(1)] }]);
  expect([(await list(a)).length, w.bucket.files.size]).toEqual([1, 1]);
});

it('stops at ten projects', async () => {
  const w = await world(), a = await w.join('a');
  for (let n = 1; n <= 9; n++) await save(a, n, NEW, rev(1));
  expect((await Promise.all([save(a, 10, NEW, rev(1)), save(a, 11, NEW, rev(1))])).map((r) => r.status).sort()).toEqual([200, 507]);
  expect(await answer(await save(a, 12, NEW, rev(1)))).toEqual([507, { error: 'projects' }]);
  expect(w.bucket.files.size).toBe(10);
  await a(at(1), { method: 'DELETE' });
  expect((await save(a, 12, NEW, rev(1))).status).toBe(200);
  expect(await answer(await a(at(1), { method: 'PATCH', body: { deleted: false } }))).toEqual([507, { error: 'projects' }]);
  await a(at(2), { method: 'DELETE' });
  expect((await a(at(1), { method: 'PATCH', body: { deleted: false } })).status).toBe(200);
  expect((await list(a)).filter((p) => p.deleted === null)).toHaveLength(10);
});

it('still saves when the space is full', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  await save(a, 2, NEW, rev(1));
  await a(at(2), { method: 'DELETE' });
  await w.db.prepare('UPDATE accounts SET bytes = 100000000').run();
  expect((await save(a, 1, [rev(1)], rev(2), { file: zip('x', 5000) })).status).toBe(200);
  expect(await answer(await save(a, 3, NEW, rev(1)))).toEqual([507, { error: 'space' }]);
  expect((await a(at(2), { method: 'PATCH', body: { deleted: false } })).status).toBe(200); // its space was counted all along
});

it('keeps a deleted one for 30 days', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  expect((await a(`${at(1)}?forever`, { method: 'DELETE' })).status).toBe(400);
  expect((await a(at(1), { method: 'DELETE' })).status).toBe(200);
  vi.setSystemTime(T0 + 29 * DAY);
  expect((await a(at(1), { method: 'DELETE' })).status).toBe(200); // doesn't begin the 30 days anew
  expect([(await list(a))[0].deleted, (await a(at(1))).status]).toEqual([T0, 200]);
  expect(await answer(await save(a, 1, [rev(1)], rev(2)))).toEqual([410, { error: 'deleted' }]);
  vi.setSystemTime(T0 + 31 * DAY);
  const again = await w.login('a');
  expect([await list(again), w.bucket.files.size, (await again(at(1))).status]).toEqual([[], 0, 404]);
  expect((await save(again, 1, [rev(1)], rev(2))).status).toBe(410);
});

it('deletes for good sooner when asked', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  await a(at(1), { method: 'DELETE' });
  expect((await a(`${at(1)}?forever`, { method: 'DELETE' })).status).toBe(200);
  expect([await list(a), w.bucket.files.size, await w.rows('SELECT bytes FROM accounts')]).toEqual([[], 0, [{ bytes: 0 }]]);
});

it('renames, which other windows notice', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1));
  const [status, { revision }] = (await answer(await a(at(1), { method: 'PATCH', body: { name: '龍の城 🏯' } }))) as [number, { revision: string }];
  expect([status, revision]).toEqual([200, expect.stringMatching(/^[\w-]{22}$/)]);
  expect(await list(a)).toMatchObject([{ name: '龍の城 🏯', revision }]);
  expect(decodeURIComponent((await a(at(1))).headers.get('X-Name')!)).toBe('龍の城 🏯');
  expect((await save(a, 1, [rev(1)], rev(2))).status).toBe(409);
  for (const body of [{ name: '  ' }, { name: 5 }, {}, { deleted: true }]) expect((await a(at(1), { method: 'PATCH', body })).status).toBe(400);
});

it('cuts long names', async () => {
  const w = await world(), a = await w.join('a');
  await save(a, 1, NEW, rev(1), { name: '龍'.repeat(200) });
  await save(a, 2, NEW, rev(1), { name: '' });
  expect((await list(a)).map((p) => p.name).sort()).toEqual(['Untitled', '龍'.repeat(80)]);
});

it('names the pictures it lacks', async () => {
  const w = await world(), a = await w.join('a');
  await w.join('b');
  await picture(w, 'a', hash(1));
  await picture(w, 'b', hash(2));
  expect(await answer(await save(a, 1, NEW, rev(1), { uses: [hash(1), hash(2), hash(3)] }))).toMatchObject([200, { lacking: [hash(2), hash(3)] }]);
});

it('removes pictures no project names', async () => {
  const w = await world(), a = await w.join('a');
  await w.join('b');
  for (const [who, h] of [['a', 1], ['a', 2], ['a', 3], ['b', 3]] as const) await picture(w, who, hash(h));
  await save(a, 1, NEW, rev(1), { uses: [hash(1)] });
  await save(a, 2, NEW, rev(1), { uses: [hash(2)] });
  await a(at(2), { method: 'DELETE' });
  await list(a);
  expect(await w.rows('SELECT account, hash FROM pictures ORDER BY account, hash')).toEqual([{ account: 'a', hash: hash(1) }, { account: 'a', hash: hash(2) }, { account: 'b', hash: hash(3) }]);
  expect([...w.bucket.files.keys()].filter((k) => k.includes('pic'))).toHaveLength(3);
});

it("answers for others' projects like for none", async () => {
  const w = await world(), a = await w.join('a'), b = await w.join('b');
  await save(a, 1, NEW, rev(1));
  const calls: [string, Asked][] = [['', {}], ['', { method: 'PATCH', body: { name: 'x' } }], ['', { method: 'PATCH', body: { deleted: false } }], ['', { method: 'DELETE' }], ['?forever', { method: 'DELETE' }]];
  for (const [more, asked] of calls) {
    const others = await answer(await b(at(1) + more, asked));
    expect([more, asked, ...others]).toEqual([more, asked, 404, { error: 'not-found' }]);
    expect(await answer(await b(at(2) + more, asked))).toEqual(others);
  }
  expect(await answer(await save(b, 1, [rev(1)], rev(2)))).toEqual(await answer(await save(b, 2, [rev(1)], rev(2))));
  expect([await list(b), await bytesOf(a, 1)]).toEqual([[], `PK${rev(1)}`]);
  expect((await save(b, 1, NEW, rev(5))).status).toBe(200); // the same id in two accounts are two projects
  expect(await bytesOf(a, 1)).toBe(`PK${rev(1)}`);
});

it("refuses what isn't a project", async () => {
  const w = await world(), a = await w.join('a'), good = { from: NEW, revision: rev(1), name: 'Inn', maps: 1, uses: [] as unknown[] };
  const put = (path: string, label: unknown, file = zip('x')) => a(path, { method: 'PUT', body: frame(label, file) });
  for (const label of ['no json', 'null', '[]', { ...good, from: [] }, { ...good, from: 'x' }, { ...good, from: ['no'] }, { ...good, revision: '../x' }, { ...good, revision: undefined }, { ...good, maps: 0 }, { ...good, maps: 1.5 }, { ...good, maps: 1000 },
    { ...good, uses: ['x'] }, { ...good, uses: Array.from({ length: 1001 }, (_, i) => hash(i)) }, { ...good, uses: null }]) expect([label, (await put(at(1), label)).status]).toEqual([label, 400]);
  expect((await put(at(1), good, new TextEncoder().encode('no zip'))).status).toBe(400);
  expect((await a(at(1), { method: 'PUT', body: 'x'.repeat(200_000) })).status).toBe(400);
  expect((await put(`${LIST}/..%2Fb`, good)).status).toBe(404);
  expect((await put(at(1), good, zip('x', 10_000_001))).status).toBe(413);
  expect([(await w.rows('SELECT 1 FROM projects')).length, w.bucket.files.size]).toEqual([0, 0]);
  expect((await put(at(1), { ...good, uses: Array.from({ length: 1000 }, (_, i) => hash(i)) }, zip('x', 10_000_000))).status).toBe(200);
});

it('tries again when the file was just replaced', async () => {
  const w = await world(), a = await w.join('a'), get = w.bucket.get;
  await save(a, 1, NEW, rev(1));
  w.bucket.get = (async () => { w.bucket.get = get; await save(a, 1, [rev(1)], rev(2)); return null; }) as never;
  const res = await a(at(1));
  expect([res.headers.get('X-Revision'), await res.text()]).toEqual([rev(2), `PK${rev(2)}`]);
  w.bucket.files.clear();
  expect((await a(at(1))).status).toBe(503);
});

it('never deletes the file a save may have stored', async () => {
  const w = await world(), a = await w.join('a'), batch = w.db.batch;
  await save(a, 1, NEW, rev(1));
  w.db.batch = (async (l: never) => { w.db.batch = batch; await batch.call(w.db, l); throw new Error('the answer got lost'); }) as never;
  expect((await save(a, 1, [rev(1)], rev(2))).status).toBe(503);
  expect(await bytesOf(a, 1)).toBe(`PK${rev(2)}`);
});
