import { normalizeCode } from '../_lib/codes';
import type { Env } from '../_lib/env';
import { gateBody, isCrossOrigin, json } from '../_lib/pages';
import { SESSION_DAYS, sessionCookie, signSession } from '../_lib/session';
import { isLockedOut, lookupTester, recordFailure } from '../_lib/testers';

export const onRequestPost = async ({ request, env }: EventContext<Env, string, unknown>): Promise<Response> => {
  if (isCrossOrigin(request)) return json({ error: 'forbidden' }, 403);
  if (!(request.headers.get('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
    return json({ error: 'unsupported-media-type' }, 415);
  }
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
    try {
      await recordFailure(env, ip, nowS);
    } catch (err) {
      console.error('unlock: failure not recorded:', err instanceof Error ? err.message : 'unknown error');
    }
    // the tenth failure itself already answers 429
    if (await isLockedOut(env, ip, nowS)) return json({ error: 'locked' }, 429);
    return json({ error: 'unknown' }, 401);
  }

  const expiresAtMs = nowMs + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const cookie = sessionCookie(await signSession(code, expiresAtMs, env.SESSION_KEY));
  return json(await gateBody(env, name), 200, { 'Set-Cookie': cookie });
};
