import type { Env } from '../../_lib/env';
import { json } from '../../_lib/pages';
import { getUpdate } from '../../_lib/updates';

/** What the app's updater reads. Anything but a whole answer is a 503: only then does the app ask GitHub itself. */
export const onRequestGet = async ({ env, request }: EventContext<Env, string, unknown>): Promise<Response> => {
  try {
    const update = await getUpdate(env, new URL(request.url).origin);
    if (update) return json(update);
    console.error('update: no whole release among the newest 10');
  } catch (err) {
    console.error('update: failed:', err instanceof Error ? err.message : 'unknown error');
  }
  return json({ error: 'not-ready' }, 503);
};
