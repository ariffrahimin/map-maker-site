import type { Env } from '../_lib/env';
import { json } from '../_lib/pages';
import { getReadyRelease } from '../_lib/releases';

export const onRequestGet = async ({ env }: EventContext<Env, string, unknown>): Promise<Response> => {
  try {
    const release = await getReadyRelease(env);
    if (release) {
      const files = (['mac', 'windows'] as const).map((platform) => ({ platform, sizeBytes: release[platform].size }));
      return json({ version: release.version, files });
    }
    console.error('version: no release with both installers among the newest 10');
  } catch (err) {
    console.error('version: release lookup failed:', err instanceof Error ? err.message : 'unknown error');
  }
  return json({ error: 'not-ready' }, 503);
};
