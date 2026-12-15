import { requireTester } from '../../_lib/auth';
import type { Env } from '../../_lib/env';
import { NOT_READY_MESSAGE, escapeHtml, htmlPage } from '../../_lib/pages';
import { assetRedirect, getReadyRelease } from '../../_lib/releases';
import { recordDownload } from '../../_lib/testers';

export const onRequestGet = async (context: EventContext<Env, string, unknown>): Promise<Response> => {
  const { request, env, params } = context;
  const platform = params.platform;
  if (platform !== 'mac' && platform !== 'windows') return htmlPage('Not found', '<p>There is no such download.</p>', 404);

  const tester = await requireTester(request, env, Date.now());
  if (!tester) {
    return htmlPage(
      'Code needed',
      `<p>${escapeHtml('Your code is missing or no longer valid. No code? Ask the game master who invited you.')}</p>`,
      401,
    );
  }

  const notReady = () => htmlPage('Not ready', `<p>${escapeHtml(NOT_READY_MESSAGE)}</p>`, 503);
  try {
    const release = await getReadyRelease(env);
    if (!release) {
      console.error('download: no release with both installers among the newest 10');
      return notReady();
    }
    const location = await assetRedirect(env, release[platform].id);
    // best-effort: a KV write limit must never stop a download
    context.waitUntil(
      recordDownload(env, tester.code, new Date()).catch((err) =>
        console.error('download: usage not recorded:', err instanceof Error ? err.message : 'unknown error'),
      ),
    );
    return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('download: failed:', err instanceof Error ? err.message : 'unknown error');
    return notReady();
  }
};
