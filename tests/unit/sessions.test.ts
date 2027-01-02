import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { endSession, newSession, readSession } from '../../functions/_lib/sessions';
import { fakeD1 } from './fakeD1';

const DAY = 86_400_000, T0 = Date.UTC(2027, 0, 2);
const setUp = async () => {
  const db = fakeD1();
  await db.prepare("INSERT INTO accounts (id, name, joined, seen) VALUES ('a', 'Mira', ?1, ?1)").bind(T0).run();
  return db;
};
const valueOf = (cookie: string) => cookie.split(';')[0];
const visit = (cookie: string) => new Request('https://site.test/', { headers: { Cookie: `other=1; ${valueOf(cookie)}` } });
const count = (db: Awaited<ReturnType<typeof setUp>>) => db.prepare('SELECT count(*) AS n FROM sessions').first('n');

it('keeps a login for 30 days from the last visit', async () => {
  const db = await setUp(), cookie = await newSession(db, 'a', T0);
  const first = await readSession(db, visit(cookie), T0 + 29 * DAY);
  expect(first?.account).toMatchObject({ id: 'a', name: 'Mira', plan: 'free', joined: T0, bytes: 0 });
  expect(valueOf(first!.renew!)).toBe(valueOf(cookie));
  const second = await readSession(db, visit(cookie), T0 + 58 * DAY);
  expect(second?.account.seen).toBe(T0 + 58 * DAY);
  expect(await readSession(db, visit(cookie), T0 + 89 * DAY)).toBeNull();
  expect(await count(db)).toBe(0);
});

it('keeps only a hash', async () => {
  const db = await setUp(), secret = valueOf(await newSession(db, 'a', T0)).split('=')[1], row = await db.prepare('SELECT * FROM sessions').first();
  expect(row).toMatchObject({ hash: createHash('sha256').update(secret).digest('hex'), account: 'a' });
  expect(JSON.stringify(row)).not.toContain(secret);
});

it("sets a cookie that scripts and other sites can't use", async () => {
  expect(await newSession(await setUp(), 'a', T0)).toMatch(/^__Host-mm=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
});

it('renews at most once a day', async () => {
  const db = await setUp(), cookie = await newSession(db, 'a', T0), before = db.writes;
  expect((await readSession(db, visit(cookie), T0 + DAY / 24))?.renew).toBeNull();
  expect(db.writes).toBe(before);
  expect((await readSession(db, visit(cookie), T0 + 1.1 * DAY))?.renew).toBeTruthy();
  expect((await readSession(db, visit(cookie), T0 + 1.2 * DAY))?.renew).toBeNull();
});

it('lets nobody in with a made-up or missing cookie', async () => {
  const db = await setUp();
  await newSession(db, 'a', T0);
  for (const c of ['__Host-mm=; Path=/', `__Host-mm=${'x'.repeat(43)}`, '__Host-mm=%00', 'x__Host-mm=1']) expect(await readSession(db, visit(c), T0)).toBeNull();
  expect(await readSession(db, new Request('https://site.test/'), T0)).toBeNull();
});

it('ends one login, or all', async () => {
  const db = await setUp(), one = await newSession(db, 'a', T0), two = await newSession(db, 'a', T0), three = await newSession(db, 'a', T0);
  expect(await endSession(db, visit(one), false)).toMatch(/^__Host-mm=; Path=\/; Max-Age=0; HttpOnly; Secure; SameSite=Lax$/);
  expect(await readSession(db, visit(one), T0)).toBeNull();
  expect(await readSession(db, visit(two), T0)).not.toBeNull();
  await endSession(db, visit(two), true);
  expect([await readSession(db, visit(three), T0), await count(db)]).toEqual([null, 0]);
});

it('sweeps up logins that ran out when the person comes back', async () => {
  const db = await setUp();
  await newSession(db, 'a', T0);
  await newSession(db, 'a', T0 + 31 * DAY);
  expect(await count(db)).toBe(1);
});
