import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY, ROUTES, SITE, T0, answer, world, type Method } from './my';

const CHANGES: Method[] = ['POST', 'PUT', 'PATCH', 'DELETE'];
let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => { vi.useFakeTimers({ now: T0, toFake: ['Date'] }); errors = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('lets nobody in without a login', async () => {
  const w = await world();
  await w.join('a');
  expect(ROUTES.length).toBeGreaterThan(1);
  for (const r of ROUTES) for (const method of ['GET', ...CHANGES] as Method[]) {
    for (const headers of [{}, { Cookie: `__Host-mm=${'x'.repeat(43)}` }] as Record<string, string>[]) {
      expect([r.path, method, ...(await answer(await w.call(r.path, { method, headers })))]).toEqual([r.path, method, 401, { error: 'login' }]);
    }
  }
});

it('refuses changes from another site', async () => {
  const w = await world(), a = await w.join('a', 'Mira');
  for (const Origin of ['', 'null', 'https://evil.test', `${SITE}.evil.test`, 'http://site.test']) for (const method of CHANGES) {
    expect(await answer(await a('/api/my/account', { method, body: { name: 'Mira' }, headers: { Origin } }))).toEqual([403, { error: 'origin' }]);
  }
  expect(await w.rows('SELECT id FROM accounts')).toHaveLength(1);
});

it('refuses a window that belongs to another account', async () => {
  const w = await world(), a = await w.join('a');
  expect(await answer(await a('/api/my/account', { headers: { 'X-Account': 'b' } }))).toEqual([403, { error: 'other-account' }]);
  expect((await a('/api/my/account', { headers: { 'X-Account': 'a' } })).status).toBe(200);
});

it('hides what went wrong', async () => {
  const w = await world(), a = await w.join('a'), prepare = w.db.prepare;
  w.db.prepare = ((sql: string) => { if (/logins/.test(sql)) throw new Error('secret detail'); return prepare(sql); }) as never;
  expect(await answer(await a('/api/my/account'))).toEqual([503, { error: 'down' }]);
  expect(errors).toHaveBeenCalledOnce();
  expect(await answer(await (await world({ DB: undefined })).call('/api/my/account'))).toEqual([503, { error: 'down' }]);
});

it('keeps answers out of every store, and the login going', async () => {
  const w = await world(), a = await w.join('a'), first = await a('/api/my/account');
  expect([first.headers.get('Cache-Control'), first.headers.get('Set-Cookie')]).toEqual(['no-store', null]);
  vi.setSystemTime(T0 + 2 * DAY);
  expect((await a('/api/my/account')).headers.get('Set-Cookie')).toMatch(/^__Host-mm=[\w-]{43};/);
});
