import type { Env } from '../_lib/env';
import { isCrossOrigin, json } from '../_lib/pages';
import { clearSessionCookie } from '../_lib/session';

export const onRequestPost = async ({ request }: EventContext<Env, string, unknown>): Promise<Response> => {
  if (isCrossOrigin(request)) return json({ error: 'forbidden' }, 403);
  return new Response(null, {
    status: 204,
    headers: { 'Set-Cookie': clearSessionCookie(), 'Cache-Control': 'no-store' },
  });
};
