import { expect, it } from 'vitest';
import { fakeD1 } from './fakeD1';

const setUp = async () => {
  const db = fakeD1(), go = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).bind(...args).run();
  await go("INSERT INTO accounts (id, name, joined, seen) VALUES ('a', 'Mira', 1, 1)");
  await go("INSERT INTO projects (account, id, name, maps, size, uses, revision, file, edited) VALUES ('a', 'p', 'Inn', 1, 5, '[]', 'r', 'a/1', 1)");
  await go("INSERT INTO pictures (account, hash, size, type, file) VALUES ('a', 'h', 7, 'png', 'a/2')");
  return { db, go, bytes: () => db.prepare("SELECT bytes FROM accounts WHERE id = 'a'").first('bytes') };
};

it('adds up what an account holds', async () => {
  const { go, bytes } = await setUp();
  expect(await bytes()).toBe(12);
  await go("UPDATE projects SET size = 9 WHERE id = 'p'");
  expect(await bytes()).toBe(16);
  await go("DELETE FROM pictures WHERE hash = 'h'");
  expect(await bytes()).toBe(9);
  await go("INSERT INTO kept (account, key, size, revision, file, edited) VALUES ('a', 'settings.json', 3, 'r', 'a/3', 1)");
  await go("UPDATE kept SET size = 1");
  expect(await bytes()).toBe(10);
});

it('takes everything along when an account goes', async () => {
  const { db, go } = await setUp();
  await go("INSERT INTO logins VALUES ('google', '1', 'a')");
  await go("INSERT INTO sessions VALUES ('h', 'a', 5)");
  await go("INSERT INTO kept (account, key, size, revision, file, edited) VALUES ('a', 'settings.json', 3, 'r', 'a/3', 1)");
  await go("DELETE FROM accounts WHERE id = 'a'");
  for (const t of ['accounts', 'logins', 'sessions', 'projects', 'pictures', 'kept']) expect([t, await db.prepare(`SELECT count(*) AS n FROM ${t}`).first('n')]).toEqual([t, 0]);
});
