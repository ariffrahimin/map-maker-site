import type { Env } from '../../../_lib/env';
import { json } from '../../../_lib/pages';
import { assetRedirect, isOut, listReleases, versionOf } from '../../../_lib/releases';
import { isSystem, updateAsset } from '../../../_lib/updates';

/** Sends the app's updater on to a release's file for `windows` or `mac`. */
export const onRequestGet = async ({ env, params }: EventContext<Env, string, unknown>): Promise<Response> => {
  const { version, system } = params;
  if (!isSystem(system)) return json({ error: 'not-found' }, 404);
  try {
    const release = (await listReleases(env)).find((r) => isOut(r) && versionOf(r) === version), asset = release && updateAsset(release, system);
    if (!asset) return json({ error: 'not-found' }, 404);
    return new Response(null, { status: 302, headers: { Location: await assetRedirect(env, asset.id), 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('update: failed:', err instanceof Error ? err.message : 'unknown error');
    return json({ error: 'not-ready' }, 503);
  }
};
