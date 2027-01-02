import type { Env } from '../../../_lib/env';
import { htmlPage } from '../../../_lib/pages';
import { OLD_HOST, SITE } from '../../../../tools/site/layout.mjs';
import { readSession } from '../../../_lib/sessions';
import { SignInError, begin, goalOf, isAdding, isProvider, problem, sendTo } from '../../../_lib/signIn';

/** Sends the visitor to Google or Discord to log in. A page that adds a login says for whom: somebody else may be logged in by now. */
export const onRequestGet = async ({ env, params, request }: EventContext<Env, string, unknown>): Promise<Response> => {
  const { provider } = params;
  if (!isProvider(provider)) return htmlPage('Not found', '<p>There is no such way to log in.</p>', 404, ['/login/', 'Back to Log in']);
  const url = new URL(request.url);
  // An account's login and its copies in the browser belong to one address.
  if (url.hostname === OLD_HOST) return sendTo(`${SITE}${url.pathname}${url.search}`);
  try {
    const to = goalOf(url.searchParams.get('to')), session = isAdding(to) && env.DB ? await readSession(env.DB, request, Date.now()) : null;
    if (isAdding(to) && !session) throw new SignInError('stale', to, 'not logged in');
    if (session && (url.searchParams.get('for') ?? session.account.id) !== session.account.id) throw new SignInError('other', to, 'somebody else by now');
    const { location, cookie } = await begin(env, url.origin, provider, to, session?.account.id);
    return sendTo(location, session?.renew ? [cookie, session.renew] : [cookie]);
  } catch (e) {
    return problem(provider, e);
  }
};
