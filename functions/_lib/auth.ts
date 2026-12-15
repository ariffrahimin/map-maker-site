import type { Env } from './env';
import { readCookie, verifySession } from './session';
import { lookupTester } from './testers';

/** Cookie -> verified session -> stored code. Null for any missing, invalid or revoked session. */
export async function requireTester(
  request: Request,
  env: Env,
  nowMs: number,
): Promise<{ code: string; name: string } | null> {
  const value = readCookie(request, 'mm_session');
  if (!value) return null;
  const code = await verifySession(value, env.SESSION_KEY, nowMs);
  if (!code) return null;
  const name = await lookupTester(env, code);
  return name === null ? null : { code, name };
}
