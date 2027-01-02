import { readJson, type My } from '../../_lib/answers';
import { json } from '../../_lib/pages';
import { endSession } from '../../_lib/sessions';

export const onRequestPost = async ({ env, request }: My): Promise<Response> => {
  const { everywhere } = await readJson(request);
  return json({}, 200, { 'Set-Cookie': await endSession(env.DB, request, everywhere === true) });
};
