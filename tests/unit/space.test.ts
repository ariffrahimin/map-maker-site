import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY, T0, answer, world, type World } from './my';

const HOOK = 'https://discord.com/api/webhooks/123/secret-part', GB = 1_000_000_000, ID = '00000000-0000-4000-8000-00000000000';
let send: ReturnType<typeof vi.fn>, errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ now: T0, toFake: ['Date'] });
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  send = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Ask = Awaited<ReturnType<World['join']>>;
const png = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, n, n >> 8]);
const picture = (a: Ask, n: number) => { const b = png(n); return a(`/api/my/pictures/${createHash('sha256').update(b).digest('hex')}`, { method: 'PUT', body: b }); };
const project = (a: Ask, n: number, from: string, to: string) => a(`/api/my/projects/${ID}${n}`, { method: 'PUT', body: `${JSON.stringify({ from: [from], revision: to.padStart(22, 'r'), name: 'x', maps: 1, uses: [] })}\nPK` });
/** Everyone else together holds `gb`, and the last count is long ago. */
const fill = async (w: World, gb: number) => {
  await w.db.prepare("INSERT OR IGNORE INTO accounts (id, name, joined, seen) VALUES ('others', 'x', 1, 1)").run();
  await w.db.prepare("UPDATE accounts SET bytes = ? WHERE id = 'others'").bind(Math.round(gb * GB)).run();
  vi.setSystemTime(Date.now() + 11 * 60_000);
};

it('refuses new things at the ceiling', async () => {
  const w = await world({ DISCORD_REPORTS: HOOK }), a = await w.join('a');
  await project(a, 1, '', '1');
  await fill(w, 8);
  for (const res of [await project(a, 2, '', '1'), await picture(a, 1), await a(`/api/my/kept/room-${ID}1.battlemap`, { method: 'PUT', body: 'x' })]) expect(await answer(res)).toEqual([507, { error: 'ceiling' }]);
  expect((await project(a, 1, '1'.padStart(22, 'r'), '2')).status).toBe(200);
  await fill(w, 7);
  expect((await picture(a, 1)).status).toBe(200);
});

it('takes the ceiling from the settings', async () => {
  const w = await world({ CEILING_GB: '20' }), a = await w.join('a');
  await fill(w, 15);
  expect((await picture(a, 1)).status).toBe(200);
  const broken = await world({ CEILING_GB: 'lots' }), b = await broken.join('b');
  await fill(broken, 9);
  expect((await picture(b, 1)).status).toBe(507);
});

it('counts at most every ten minutes', async () => {
  const w = await world(), a = await w.join('a');
  await picture(a, 1);
  const prepare = vi.spyOn(w.db, 'prepare');
  for (let i = 2; i < 6; i++) await picture(a, i);
  expect(prepare.mock.calls.filter(([sql]) => /sum\(bytes\)/i.test(sql))).toHaveLength(0);
});

it('tells the owner once at half and once at the whole', async () => {
  const w = await world({ DISCORD_REPORTS: HOOK }), a = await w.join('a', 'Mira'), told: number[] = [];
  let n = 0;
  for (const gb of [3.9, 4.1, 4.2, 8.1, 8.2, 3, 4.1]) { await fill(w, gb); await picture(a, ++n); told.push(send.mock.calls.length); }
  expect(told).toEqual([0, 1, 1, 2, 2, 2, 3]);
  const texts = send.mock.calls.map(([url, init]) => [url, JSON.parse((init as RequestInit).body as string)] as const);
  expect(texts.map(([, t]) => t.content)).toEqual([
    'Cartogrim accounts hold 4.1 GB now, half of the 8 GB they may hold together.',
    'Cartogrim accounts hold 8.1 GB now. New projects and pictures are refused at 8 GB; saving goes on.',
    'Cartogrim accounts hold 4.1 GB now, half of the 8 GB they may hold together.',
  ]);
  expect([texts[0][0], texts[0][1].allowed_mentions]).toEqual([HOOK, { parse: [] }]);
});

it("goes on when Discord doesn't answer", async () => {
  const w = await world({ DISCORD_REPORTS: HOOK }), a = await w.join('a');
  await fill(w, 5);
  send.mockRejectedValue(new Error(`no way to ${HOOK}`));
  expect((await picture(a, 1)).status).toBe(200);
  expect(errors.mock.calls.flat().join()).not.toContain('secret-part');
  const quiet = await world(), b = await quiet.join('b');
  await fill(quiet, 5);
  expect((await picture(b, 1)).status).toBe(200);
});

const room = (a: Ask, n: number, size: number) => a(`/api/my/kept/room-${ID}${n}.battlemap`, { method: 'PUT', body: new Uint8Array(size) });
const bytesOf = async (w: World, id = 'a') => (await w.rows('SELECT bytes FROM accounts WHERE id = ?', id))[0].bytes;

it('has the last word on room when it writes, also for rooms sent at once', async () => {
  const w = await world(), a = await w.join('a');
  await w.db.prepare("UPDATE accounts SET bytes = 99000000 WHERE id = 'a'").run();
  // All five are on their way before the first is written down.
  const put = w.bucket.put.bind(w.bucket), waiting: (() => void)[] = [];
  const held = vi.spyOn(w.bucket, 'put').mockImplementation((async (...args: Parameters<typeof put>) => {
    await new Promise<void>((r) => { waiting.push(r); if (waiting.length === 5) for (const go of waiting) go(); });
    return put(...args);
  }) as never);
  const all = await Promise.all([1, 2, 3, 4, 5].map((n) => room(a, n, 600_000)));
  held.mockRestore();
  expect(all.map((r) => r.status).sort()).toEqual([200, 507, 507, 507, 507]);
  expect(await answer(all.find((r) => r.status === 507)!)).toEqual([507, { error: 'space' }]);
  expect([await bytesOf(w), w.bucket.files.size, (await w.rows('SELECT key FROM kept')).length]).toEqual([99_600_000, 1, 1]);
  // One that gets smaller always may.
  await w.db.prepare("UPDATE accounts SET bytes = 120000000 WHERE id = 'a'").run();
  const [{ key }] = await w.rows('SELECT key FROM kept'), n = Number(String(key).slice(-11, -10));
  expect([(await room(a, n, 500_000)).status, (await room(a, n, 500_001)).status]).toEqual([200, 507]);
  expect(w.bucket.files.size).toBe(1);
});

it('counts what a project says of itself', async () => {
  const w = await world(), a = await w.join('a'), uses = Array.from({ length: 50 }, (_, i) => String(i).padStart(64, '0'));
  const label = { from: [''], revision: 'r'.repeat(22), name: 'x', maps: 1, uses };
  await a(`/api/my/projects/${ID}1`, { method: 'PUT', body: `${JSON.stringify(label)}\nPK` });
  expect(await bytesOf(w)).toBe(JSON.stringify(uses).length + 2);
  // Its file is still told by its own length.
  expect(await (await a(`/api/my/projects/${ID}1`)).text()).toBe('PK');
});

it('keeps the 50 projects that were deleted last', async () => {
  const w = await world(), a = await w.join('a');
  await project(a, 1, '', '1');
  for (let i = 0; i < 60; i++) {
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    await w.bucket.put(`a/f${i}`, 'PK');
    await w.db.prepare("INSERT OR REPLACE INTO projects VALUES ('a', ?, 'x', 1, 2, '[]', 'r', ?, ?, ?)").bind(id, `a/f${i}`, i, T0 - DAY + i).run();
  }
  const { projects } = (await (await a('/api/my/projects')).json()) as { projects: { deleted: number | null }[] };
  const gone = projects.filter((p) => p.deleted !== null).map((p) => p.deleted! - T0 + DAY).sort((x, y) => x - y);
  expect([gone.length, gone[0], gone[49]]).toEqual([50, 10, 59]);
  expect([...w.bucket.files.keys()].filter((k) => k.startsWith('a/f'))).toHaveLength(50);
});

it('sweeps up files that no row names, a day later and once a day', async () => {
  const w = await world(), a = await w.join('a'), b = await w.join('b');
  await picture(a, 1);
  const uses = (await w.rows('SELECT hash FROM pictures')).map((r) => r.hash);
  await a(`/api/my/projects/${ID}1`, { method: 'PUT', body: `${JSON.stringify({ from: [''], revision: 'r'.repeat(22), name: 'x', maps: 1, uses })}\nPK` });
  await room(a, 1, 5);
  await project(b, 1, '', '1');
  const named = [...w.bucket.files.keys()];
  // The database failed after these were uploaded.
  for (let i = 0; i < 1005; i++) await w.bucket.put(`a/0lost${i}`, 'x');
  await w.bucket.put('b/lost', 'x');
  const list = vi.spyOn(w.bucket, 'list');
  await a('/api/my/projects');
  expect(w.bucket.files.size).toBe(named.length + 1006);
  vi.setSystemTime(T0 + DAY + 60_000);
  await w.bucket.put('a/young', 'x');
  await a('/api/my/projects');
  await a('/api/my/projects');
  expect([...w.bucket.files.keys()].sort()).toEqual([...named, 'a/young', 'b/lost'].sort());
  // Two pages of names each time it looked: once on each day.
  expect(list).toHaveBeenCalledTimes(4);
  // Nobody waits for it in vain.
  vi.setSystemTime(T0 + 3 * DAY);
  list.mockRejectedValue(new Error('no bucket'));
  expect((await a('/api/my/projects')).status).toBe(200);
});
