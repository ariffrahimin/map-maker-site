import editor from '../../../content/editor.json';
import { Refusal, refuse, type My } from '../../_lib/answers';
import { readSession } from '../../_lib/sessions';

/** Everything under /api/my goes through here: only with a login, and changes only from this site's own pages. */
export const onRequest = async (context: My): Promise<Response> => {
  const res = await answer(context);
  // By this an open window learns that there is a newer editor.
  res.headers.set('X-Editor', editor.now.slice(0, 10));
  return res;
};

async function answer({ request, env, data, next }: My): Promise<Response> {
  try {
    if (!env.DB || !env.FILES) throw new Error('no database or bucket');
    const now = Date.now(), session = await readSession(env.DB, request, now);
    if (!session) return refuse('login');
    if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) return refuse('origin');
    const meant = request.headers.get('X-Account');
    if (meant !== null && meant !== session.account.id) return refuse('other-account');
    data.account = session.account;
    data.now = now;
    const given = await next().catch((e: unknown) => {
      if (e instanceof Refusal) return refuse(e.code, e.more);
      throw e;
    }), res = new Response(given.body, given);
    if (!res.headers.has('Cache-Control')) res.headers.set('Cache-Control', 'no-store');
    if (session.renew && !res.headers.has('Set-Cookie')) res.headers.append('Set-Cookie', session.renew);
    return res;
  } catch (e) {
    console.error('my:', e instanceof Error ? e.message : 'unknown error');
    return refuse('down');
  }
}
