import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY, T0, answer, world, type World } from './my';

beforeEach(() => { vi.useFakeTimers({ now: T0, toFake: ['Date'] }); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const project = async (w: World, account: string, id: string, size = 10, deleted: number | null = null) => {
  w.bucket.files.set(`${account}/${id}`, new Uint8Array(size));
  await w.db.prepare("INSERT INTO projects (account, id, name, maps, size, uses, revision, file, edited, deleted) VALUES (?, ?, 'Inn', 1, ?, '[]', 'r', ?, 1, ?)").bind(account, id, size, `${account}/${id}`, deleted).run();
};

it('tells the account', async () => {
  const w = await world(), a = await w.join('a', '龍');
  await project(w, 'a', 'p');
  await project(w, 'a', 'q', 7, T0);
  await w.db.prepare("INSERT INTO logins VALUES ('discord', '9', 'a')").run();
  expect(await answer(await a('/api/my/account'))).toEqual([200, {
    id: 'a', name: '龍', joined: T0, plan: 'free', logins: ['discord', 'google'], limits: { projects: 10, bytes: 100_000_000 }, used: { projects: 1, bytes: 17 },
  }]);
});

it('changes the name', async () => {
  const w = await world(), a = await w.join('a', 'Mira'), b = await w.join('b', 'Tom');
  const to = (name: unknown) => a('/api/my/account', { method: 'PATCH', body: { name } });
  expect(await answer(await to('  Mira \n of  Ash '))).toEqual([200, { name: 'Mira of Ash' }]);
  expect(await answer(await to('🐉'.repeat(90)))).toEqual([200, { name: '🐉'.repeat(80) }]);
  for (const bad of ['', '  ', 7, undefined]) expect((await to(bad)).status).toBe(400);
  expect(await (await a('/api/my/account')).json()).toMatchObject({ name: '🐉'.repeat(80) });
  expect(await (await b('/api/my/account')).json()).toMatchObject({ name: 'Tom' });
});

it('deletes an account whole', async () => {
  const w = await world(), a = await w.join('a', 'Mira'), b = await w.join('b');
  await project(w, 'a', 'p');
  await project(w, 'b', 'p');
  await w.login('a');
  for (let i = 0; i < 2500; i++) w.bucket.files.set(`a/f${i}`, new Uint8Array(1));
  for (const body of [{ name: 'mira' }, { name: '' }, {}, 'no json']) expect((await a('/api/my/account', { method: 'DELETE', body })).status).toBe(400);
  expect([w.bucket.files.size, (await w.rows('SELECT 1 FROM accounts')).length]).toEqual([2502, 2]);
  const res = await a('/api/my/account', { method: 'DELETE', body: { name: ' Mira ' } });
  expect([res.status, res.headers.get('Set-Cookie')]).toEqual([200, expect.stringMatching(/^__Host-mm=; .*Max-Age=0/)]);
  expect([...w.bucket.files.keys()]).toEqual(['b/p']);
  for (const t of ['logins', 'sessions', 'projects']) expect(await w.rows(`SELECT DISTINCT account FROM ${t}`)).toEqual([{ account: 'b' }]);
  expect([(await a('/api/my/account')).status, (await b('/api/my/account')).status]).toEqual([401, 200]);
});

it('can be asked again when deleting broke off', async () => {
  const w = await world(), a = await w.join('a', 'Mira'), remove = w.bucket.delete;
  await project(w, 'a', 'p');
  w.bucket.delete = async () => { throw new Error('busy'); };
  expect((await a('/api/my/account', { method: 'DELETE', body: { name: 'Mira' } })).status).toBe(503);
  expect((await a('/api/my/account')).status).toBe(200);
  w.bucket.delete = remove;
  expect((await a('/api/my/account', { method: 'DELETE', body: { name: 'Mira' } })).status).toBe(200);
  expect(w.bucket.files.size).toBe(0);
});

it('logs out here, or everywhere', async () => {
  const w = await world(), one = await w.join('a'), two = await w.login('a'), three = await w.login('a');
  vi.setSystemTime(T0 + 2 * DAY); // a day on, when the cookie would be renewed
  const res = await one('/api/my/logout', { method: 'POST', body: {} });
  expect([res.status, res.headers.getSetCookie()]).toEqual([200, [expect.stringMatching(/Max-Age=0/)]]);
  expect([(await one('/api/my/account')).status, (await two('/api/my/account')).status]).toEqual([401, 200]);
  await two('/api/my/logout', { method: 'POST', body: { everywhere: true } });
  expect((await three('/api/my/account')).status).toBe(401);
});
