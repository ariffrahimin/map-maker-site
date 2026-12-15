import { normalizeCode } from '../_lib/codes';
import type { Env } from '../_lib/env';
import { gateBody, json } from '../_lib/pages';
import { SESSION_DAYS, sessionCookie, signSession } from '../_lib/session';
import { isLockedOut, lookupTester, recordFailure } from '../_lib/testers';

export const onRequestPost = async ({ request, env }: EventContext<Env, string, unknown>): Promise<Response> => {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const nowMs = Date.now();
  const nowS = Math.floor(nowMs / 1000);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: 'bad-request' }, 400);
  }
  const raw = (input as { code?: unknown } | null)?.code;
  if (typeof raw !== 'string') return json({ error: 'bad-request' }, 400);

  if (await isLockedOut(env, ip, nowS)) return json({ error: 'locked' }, 429);

  const code = normalizeCode(raw);
  const name = code ? await lookupTester(env, code) : null;
  if (!code || name === null) {
    await recordFailure(env, ip, nowS);
    // the tenth failure itself already answers 429
    if (await isLockedOut(env, ip, nowS)) return json({ error: 'locked' }, 429);
    return json({ error: 'unknown' }, 401);
  }

  const expiresAtMs = nowMs + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const cookie = sessionCookie(await signSession(code, expiresAtMs, env.SESSION_KEY));
  return json(await gateBody(env, name), 200, { 'Set-Cookie': cookie });
};
