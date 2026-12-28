import type { Env } from './_lib/env';
import { GUIDE_HTML } from './_lib/guide-html';
import { escapeHtml, htmlPage } from './_lib/pages';
import { getReadyRelease } from './_lib/releases';

export const onRequestGet = async ({ env }: EventContext<Env, string, unknown>): Promise<Response> => {
  let version = 'test build';
  try {
    const release = await getReadyRelease(env);
    if (release) version = release.version;
  } catch (err) {
    console.error('guide: release lookup failed:', err instanceof Error ? err.message : 'unknown error');
  }

  return htmlPage('Map Maker tester guide', GUIDE_HTML.replaceAll('{{version}}', () => escapeHtml(version)), 200);
};
