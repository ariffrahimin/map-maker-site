import type { Env } from '../_lib/env';
import { json } from '../_lib/pages';
import { getReadyRelease } from '../_lib/releases';

export const onRequestGet = async ({ env }: EventContext<Env, string, unknown>): Promise<Response> => {
  try {
    const release = await getReadyRelease(env);
    if (release) return json({ version: release.version });
  } catch (err) {
    console.error('version: release lookup failed:', err instanceof Error ? err.message : 'unknown error');
  }
  return json({ error: 'not-ready' }, 503);
};
