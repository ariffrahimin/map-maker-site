import type { Env } from '../_lib/env';
import { clearSessionCookie } from '../_lib/session';

export const onRequestPost = async (_context: EventContext<Env, string, unknown>): Promise<Response> =>
  new Response(null, {
    status: 204,
    headers: { 'Set-Cookie': clearSessionCookie(), 'Cache-Control': 'no-store' },
  });
