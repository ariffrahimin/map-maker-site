import { requireTester } from '../_lib/auth';
import type { Env } from '../_lib/env';
import { gateBody, json } from '../_lib/pages';

export const onRequestGet = async ({ request, env }: EventContext<Env, string, unknown>): Promise<Response> => {
  const tester = await requireTester(request, env, Date.now());
  if (!tester) return json({ error: 'signed-out' }, 401);
  return json(await gateBody(env, tester.name));
};
