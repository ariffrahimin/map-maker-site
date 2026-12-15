import { describe, expect, it } from 'vitest';
import type { Env } from '../../functions/_lib/env';
import { requireTester } from '../../functions/_lib/auth';
import { signSession } from '../../functions/_lib/session';
import { isLockedOut, lookupTester, recordDownload, recordFailure } from '../../functions/_lib/testers';
import { FakeKv } from './fakeKv';

const CODE = 'EMBER-WYVERN-4821';
const T0 = 1_800_000_000; // epoch seconds

function setup() {
  const clock = { nowS: T0 };
  const kv = new FakeKv(() => clock.nowS);
  const env: Env = { TESTERS: kv.asKv(), GITHUB_TOKEN: 't', SESSION_KEY: 'k', APP_REPO: 'o/r' };
  return { clock, kv, env };
}

describe('lookupTester', () => {
  it('returns the name, then null once deleted', async () => {
    const { kv, env } = setup();
    await kv.put(`code:${CODE}`, 'Sam');
    expect(await lookupTester(env, CODE)).toBe('Sam');
    await kv.delete(`code:${CODE}`);
    expect(await lookupTester(env, CODE)).toBeNull();
  });
});

describe('failure counting', () => {
  it('locks out on the tenth failure and releases after the window', async () => {
    const { kv, env } = setup();
    for (let i = 0; i < 9; i++) await recordFailure(env, '1.2.3.4', T0 + i);
    expect(await isLockedOut(env, '1.2.3.4', T0 + 9)).toBe(false);
    await recordFailure(env, '1.2.3.4', T0 + 9);
    expect(await isLockedOut(env, '1.2.3.4', T0 + 10)).toBe(true);
    expect(await isLockedOut(env, '5.6.7.8', T0 + 10)).toBe(false);
    expect(JSON.parse((await kv.get('fail:1.2.3.4'))!)).toEqual({ count: 10, until: T0 + 600 });
    expect(await isLockedOut(env, '1.2.3.4', T0 + 601)).toBe(false);
    // the count restarts
    await recordFailure(env, '1.2.3.4', T0 + 601);
    expect(JSON.parse((await kv.get('fail:1.2.3.4'))!)).toEqual({ count: 1, until: T0 + 601 + 600 });
  });

  it('uses an expiration at least 60 s ahead when the window is nearly over', async () => {
    const { clock, kv, env } = setup();
    await recordFailure(env, '9.9.9.9', T0);
    clock.nowS = T0 + 590; // only 10 s of window left; KV would reject expiration = until
    await recordFailure(env, '9.9.9.9', T0 + 590);
    expect(JSON.parse((await kv.get('fail:9.9.9.9'))!)).toEqual({ count: 2, until: T0 + 600 });
    expect(kv.map.get('fail:9.9.9.9')!.expiresAtS).toBe(T0 + 650);
    expect(await isLockedOut(env, '9.9.9.9', T0 + 601)).toBe(false);
  });

  it('treats corrupt stored data as empty', async () => {
    const { kv, env } = setup();
    await kv.put('fail:1.1.1.1', 'not json');
    expect(await isLockedOut(env, '1.1.1.1', T0)).toBe(false);
    await recordFailure(env, '1.1.1.1', T0);
    expect(JSON.parse((await kv.get('fail:1.1.1.1'))!).count).toBe(1);
  });
});

describe('recordDownload', () => {
  it('counts downloads and keeps first/last', async () => {
    const { kv, env } = setup();
    await recordDownload(env, CODE, new Date('2026-12-15T10:00:00.000Z'));
    await recordDownload(env, CODE, new Date('2026-12-16T11:00:00.000Z'));
    expect(JSON.parse((await kv.get(`use:${CODE}`))!)).toEqual({
      first: '2026-12-15T10:00:00.000Z',
      last: '2026-12-16T11:00:00.000Z',
      downloads: 2,
    });
  });
});

describe('requireTester', () => {
  const NOW_MS = T0 * 1000;
  const reqWith = (value: string) =>
    new Request('https://x.test/api', { headers: { Cookie: `mm_session=${value}` } });

  it('returns code and name for a valid cookie and stored code', async () => {
    const { kv, env } = setup();
    await kv.put(`code:${CODE}`, 'Sam');
    const v = await signSession(CODE, NOW_MS + 10_000, 'k');
    expect(await requireTester(reqWith(v), env, NOW_MS)).toEqual({ code: CODE, name: 'Sam' });
  });

  it('returns null once the code is deleted', async () => {
    const { kv, env } = setup();
    await kv.put(`code:${CODE}`, 'Sam');
    const v = await signSession(CODE, NOW_MS + 10_000, 'k');
    await kv.delete(`code:${CODE}`);
    expect(await requireTester(reqWith(v), env, NOW_MS)).toBeNull();
  });

  it('returns null for missing, tampered, expired or old-key cookies', async () => {
    const { kv, env } = setup();
    await kv.put(`code:${CODE}`, 'Sam');
    const v = await signSession(CODE, NOW_MS + 10_000, 'k');
    expect(await requireTester(new Request('https://x.test/'), env, NOW_MS)).toBeNull();
    expect(await requireTester(reqWith(v.slice(0, -3)), env, NOW_MS)).toBeNull();
    expect(await requireTester(reqWith('garbage'), env, NOW_MS)).toBeNull();
    expect(await requireTester(reqWith(v), env, NOW_MS + 20_000)).toBeNull();
    const old = await signSession(CODE, NOW_MS + 10_000, 'old-key');
    expect(await requireTester(reqWith(old), env, NOW_MS)).toBeNull();
  });
});
