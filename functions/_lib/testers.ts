import type { Env } from './env';

const LOCKOUT_FAILURES = 10;
const LOCKOUT_WINDOW_S = 600;
/** Workers KV rejects an expiration less than 60 seconds ahead. */
const KV_MIN_EXPIRATION_S = 60;

interface FailRecord {
  count: number;
  until: number;
}

export function lookupTester(env: Env, code: string): Promise<string | null> {
  return env.TESTERS.get(`code:${code}`);
}

async function readFailures(env: Env, ip: string, nowS: number): Promise<FailRecord | null> {
  const raw = await env.TESTERS.get(`fail:${ip}`);
  if (!raw) return null;
  try {
    const rec = JSON.parse(raw) as Partial<FailRecord> | null;
    if (!rec || typeof rec.count !== 'number' || typeof rec.until !== 'number') return null;
    return rec.until > nowS ? { count: rec.count, until: rec.until } : null;
  } catch {
    return null;
  }
}

export async function isLockedOut(env: Env, ip: string, nowS: number): Promise<boolean> {
  const rec = await readFailures(env, ip, nowS);
  return rec !== null && rec.count >= LOCKOUT_FAILURES;
}

export async function recordFailure(env: Env, ip: string, nowS: number): Promise<void> {
  const prev = await readFailures(env, ip, nowS);
  const rec: FailRecord = prev
    ? { count: prev.count + 1, until: prev.until }
    : { count: 1, until: nowS + LOCKOUT_WINDOW_S };
  await env.TESTERS.put(`fail:${ip}`, JSON.stringify(rec), {
    expiration: Math.max(rec.until, nowS + KV_MIN_EXPIRATION_S),
  });
}

export async function recordDownload(env: Env, code: string, now: Date): Promise<void> {
  const key = `use:${code}`;
  const iso = now.toISOString();
  let first = iso;
  let downloads = 0;
  const raw = await env.TESTERS.get(key);
  if (raw) {
    try {
      const prev = JSON.parse(raw) as { first?: unknown; downloads?: unknown };
      if (typeof prev.first === 'string') first = prev.first;
      if (typeof prev.downloads === 'number') downloads = prev.downloads;
    } catch {
      // corrupt record: start over
    }
  }
  await env.TESTERS.put(key, JSON.stringify({ first, last: iso, downloads: downloads + 1 }));
}
