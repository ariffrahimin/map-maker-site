import type { My } from '../../../_lib/answers';
import { json } from '../../../_lib/pages';
import { discard, endWaits, sweep } from '../../../_lib/space';

/** The account's projects, the newest first. What waited its 30 days goes now, and pictures no project names. */
export const onRequestGet = async (c: My): Promise<Response> => {
  const { env: { DB, FILES }, data: { account, now } } = c;
  const [old, unused, projects] = await DB.batch<Record<string, unknown>>([
    endWaits(DB, account.id, now),
    DB.prepare(`DELETE FROM pictures WHERE account = ?1 AND hash NOT IN
      (SELECT u.value FROM projects p, json_each(p.uses) u WHERE p.account = ?1) RETURNING file`).bind(account.id),
    DB.prepare('SELECT id, name, maps, size, edited, revision, deleted FROM projects WHERE account = ? ORDER BY edited DESC, id').bind(account.id),
  ]);
  await discard(FILES, [...old.results, ...unused.results].map((r) => r.file as string));
  c.waitUntil(sweep(c));
  return json({ now, projects: projects.results });
};
