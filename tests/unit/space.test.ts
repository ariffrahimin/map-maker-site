import { createHash } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { T0, answer, world, type World } from './my';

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
    'Map Maker accounts hold 4.1 GB now, half of the 8 GB they may hold together.',
    'Map Maker accounts hold 8.1 GB now. New projects and pictures are refused at 8 GB; saving goes on.',
    'Map Maker accounts hold 4.1 GB now, half of the 8 GB they may hold together.',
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
