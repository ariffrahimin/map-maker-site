import { readJson, refuse, type My } from '../../_lib/answers';
import { cleanName } from '../../_lib/names';
import { json } from '../../_lib/pages';
import { planOf } from '../../_lib/plans';
import { endSession } from '../../_lib/sessions';

export const onRequestGet = async ({ env, data: { account } }: My): Promise<Response> => {
  const [logins, projects] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare('SELECT provider FROM logins WHERE account = ? ORDER BY provider').bind(account.id),
    env.DB.prepare('SELECT count(*) AS n FROM projects WHERE account = ? AND deleted IS NULL').bind(account.id),
  ]);
  return json({
    id: account.id, name: account.name, joined: account.joined, plan: account.plan,
    logins: logins.results.map((l) => l.provider), limits: planOf(account.plan),
    used: { projects: projects.results[0].n, bytes: account.bytes },
  });
};

/** Another name to be shown by. */
export const onRequestPatch = async ({ env, request, data: { account } }: My): Promise<Response> => {
  const name = cleanName((await readJson(request)).name, '');
  if (!name) return refuse('bad');
  await env.DB.prepare('UPDATE accounts SET name = ? WHERE id = ?').bind(name, account.id).run();
  return json({ name });
};

/** Deletes the account and everything in it. The files go first: if that breaks off, the person can ask again. */
export const onRequestDelete = async ({ env, request, data: { account } }: My): Promise<Response> => {
  const { name } = await readJson(request);
  if (typeof name !== 'string' || name.trim().normalize() !== account.name.normalize()) return refuse('bad');
  const sweep = async () => {
    for (;;) {
      const { objects } = await env.FILES.list({ prefix: `${account.id}/`, limit: 1000 });
      if (!objects.length) return;
      await env.FILES.delete(objects.map((o) => o.key));
    }
  };
  await sweep();
  const cookie = await endSession(env.DB, request, true);
  await env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account.id).run();
  // Once more, for a save that was under way in another window.
  await sweep().catch((e: unknown) => console.error('my: files left behind:', e instanceof Error ? e.message : 'unknown error'));
  return json({}, 200, { 'Set-Cookie': cookie });
};
