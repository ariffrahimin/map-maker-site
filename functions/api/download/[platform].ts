import type { Env } from '../../_lib/env';
import { NOT_READY_MESSAGE, escapeHtml, htmlPage } from '../../_lib/pages';
import { assetRedirect, getReadyRelease } from '../../_lib/releases';

/** Sends anyone to the newest release's installer for `mac` or `windows`. */
export const onRequestGet = async ({ env, params }: EventContext<Env, string, unknown>): Promise<Response> => {
  const platform = params.platform;
  if (platform !== 'mac' && platform !== 'windows') return htmlPage('Not found', '<p>There is no such download.</p>', 404);

  const notReady = () => htmlPage('Not ready', `<p>${escapeHtml(NOT_READY_MESSAGE)}</p>`, 503);
  try {
    const release = await getReadyRelease(env);
    if (!release) {
      console.error('download: no release with both installers among the newest 10');
      return notReady();
    }
    const location = await assetRedirect(env, release[platform].id);
    return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('download: failed:', err instanceof Error ? err.message : 'unknown error');
    return notReady();
  }
};
