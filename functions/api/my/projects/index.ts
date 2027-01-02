import type { My } from '../../../_lib/answers';
import { json } from '../../../_lib/pages';
import { discard } from '../../../_lib/space';

const WAITS = 30 * 86_400_000;

/** The account's projects, the newest first. What waited its 30 days goes now, and pictures no project names. */
export const onRequestGet = async ({ env: { DB, FILES }, data: { account, now } }: My): Promise<Response> => {
  const [old, unused, projects] = await DB.batch<Record<string, unknown>>([
    DB.prepare('DELETE FROM projects WHERE account = ? AND deleted <= ? RETURNING file').bind(account.id, now - WAITS),
    DB.prepare(`DELETE FROM pictures WHERE account = ?1 AND hash NOT IN
      (SELECT u.value FROM projects p, json_each(p.uses) u WHERE p.account = ?1) RETURNING file`).bind(account.id),
    DB.prepare('SELECT id, name, maps, size, edited, revision, deleted FROM projects WHERE account = ? ORDER BY edited DESC, id').bind(account.id),
  ]);
  await discard(FILES, [...old.results, ...unused.results].map((r) => r.file as string));
  return json({ now, projects: projects.results });
};
