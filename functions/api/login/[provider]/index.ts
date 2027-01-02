import type { Env } from '../../../_lib/env';
import { htmlPage } from '../../../_lib/pages';
import { OLD_HOST, SITE } from '../../../../tools/site/layout.mjs';
import { begin, goalOf, isProvider, problem, sendTo } from '../../../_lib/signIn';

/** Sends the visitor to Google or Discord to log in. */
export const onRequestGet = async ({ env, params, request }: EventContext<Env, string, unknown>): Promise<Response> => {
  const { provider } = params;
  if (!isProvider(provider)) return htmlPage('Not found', '<p>There is no such way to log in.</p>', 404, ['/login/', 'Back to Log in']);
  const url = new URL(request.url);
  // An account's login and its copies in the browser belong to one address.
  if (url.hostname === OLD_HOST) return sendTo(`${SITE}${url.pathname}${url.search}`);
  try {
    const { location, cookie } = await begin(env, url.origin, provider, goalOf(url.searchParams.get('to')));
    return sendTo(location, [cookie]);
  } catch (e) {
    return problem(provider, e);
  }
};
