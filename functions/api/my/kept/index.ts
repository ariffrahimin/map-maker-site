import type { My } from '../../../_lib/answers';
import { json } from '../../../_lib/pages';

/** The saved rooms and the settings of the account. */
export const onRequestGet = async ({ env, data: { account } }: My): Promise<Response> => {
  const { results } = await env.DB.prepare('SELECT key, size, revision FROM kept WHERE account = ? ORDER BY key').bind(account.id).all();
  return json({ items: results });
};
