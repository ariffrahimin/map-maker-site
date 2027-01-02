import type { Env } from '../../../_lib/env';
import { htmlPage } from '../../../_lib/pages';
import { endSession, newSession, readSession } from '../../../_lib/sessions';
import { SignInError, accountFor, addLogin, arrive, finish, isProvider, problem } from '../../../_lib/signIn';

/** Where Google and Discord send the visitor back to. */
export const onRequestGet = async ({ env, params, request }: EventContext<Env, string, unknown>): Promise<Response> => {
  const { provider } = params;
  if (!isProvider(provider)) return htmlPage('Not found', '<p>There is no such way to log in.</p>', 404, ['/login/', 'Back to Log in']);
  try {
    const { person, to } = await finish(env, request, provider), db = env.DB!, now = Date.now();
    if (to === 'add' || to === 'add-window') {
      const session = await readSession(db, request, now);
      if (!session) throw new SignInError('stale', to, 'not logged in');
      if (!(await addLogin(db, session.account.id, person))) throw new SignInError('taken', to, 'taken');
      return arrive(to, session.renew ? [session.renew] : []);
    }
    const account = await accountFor(db, person, now);
    await endSession(db, request, false);
    return arrive(to, [await newSession(db, account, now)]);
  } catch (e) {
    return problem(provider, e);
  }
};
