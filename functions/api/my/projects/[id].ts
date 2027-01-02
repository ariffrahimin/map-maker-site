import { Refusal, readJson, type My } from '../../../_lib/answers';
import { readFrame } from '../../../_lib/frame';
import { cleanName } from '../../../_lib/names';
import { json } from '../../../_lib/pages';
import { planOf } from '../../../_lib/plans';
import { randomId } from '../../../_lib/sessions';
import { discard, makeRoom } from '../../../_lib/space';

interface Row { name: string; revision: string; file: string; edited: number; deleted: number | null }

const LABEL = 100_000, FILE = 10_000_000, REVISION = /^[\w-]{22}$/, HASH = /^[0-9a-f]{64}$/;

function idOf({ params }: My): string {
  const id = String(params.id);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw new Refusal('not-found');
  return id;
}

const rowOf = ({ env, data }: My, id: string) =>
  env.DB.prepare('SELECT name, revision, file, edited, deleted FROM projects WHERE account = ? AND id = ?').bind(data.account.id, id).first<Row>();

async function mustHave(c: My, id: string): Promise<Row> {
  const row = await rowOf(c, id);
  if (!row) throw new Refusal('not-found');
  return row;
}

export const onRequestGet = async (c: My): Promise<Response> => {
  const id = idOf(c);
  let row = await mustHave(c, id), file = await c.env.FILES.get(row.file);
  if (!file) {
    // A save may have put another file in its place just now.
    row = await mustHave(c, id);
    file = await c.env.FILES.get(row.file);
  }
  if (!file) throw new Error('a project without its file');
  return new Response(file.body as unknown as BodyInit, { headers: { 'Content-Type': 'application/zip', 'X-Revision': row.revision, 'X-Name': encodeURIComponent(row.name) } });
};

/**
 * Stores a project. `from` names every revision the save may follow: the last one known to be stored, those sent since
 * whose answers never came, and '' when the project may not be there yet. Anything else there is another window's work.
 */
export const onRequestPut = async (c: My): Promise<Response> => {
  const { env, data: { account, now } } = c, id = idOf(c), { label, file } = await readFrame(c.request, LABEL, FILE);
  const { from, revision, maps, uses } = label, name = cleanName(label.name, 'Untitled');
  const texts = (list: unknown, max: number, form: RegExp): list is string[] => Array.isArray(list) && list.length <= max && list.every((t) => typeof t === 'string' && form.test(t));
  if (!texts(from, 200, /^$|^[\w-]{22}$/) || !from.length || typeof revision !== 'string' || !REVISION.test(revision)
    || !Number.isInteger(maps) || (maps as number) < 1 || (maps as number) > 999 || !texts(uses, 1000, HASH) || file[0] !== 0x50 || file[1] !== 0x4b) throw new Refusal('bad');

  const lacking = env.DB.prepare('SELECT value FROM json_each(?) WHERE value NOT IN (SELECT hash FROM pictures WHERE account = ?)').bind(JSON.stringify(uses), account.id);
  const stored = (edited: number, missing: { value?: unknown }[]) => json({ revision, edited, lacking: missing.map((m) => m.value) });
  /** What a row that is there says to this save: done already, or refused; else the save may go on. */
  const judge = async (row: Row): Promise<Response | null> => {
    if (row.deleted !== null) throw new Refusal('deleted');
    if (row.revision === revision) return stored(row.edited, (await lacking.all()).results);
    if (!from.includes(row.revision)) throw new Refusal('newer', { revision: row.revision, edited: row.edited });
    return null;
  };

  const judgeNow = async (): Promise<{ row: Row | null; done: Response | null }> => {
    const row = await rowOf(c, id);
    if (!row && !from.includes('')) throw new Refusal('deleted');
    return { row, done: row && (await judge(row)) };
  };

  let { row, done } = await judgeNow();
  if (done) return done;
  if (!row) await makeRoom(c, { project: true, bytes: file.length });

  // The new file first, then the list, then the old file: whatever breaks off, the list names a whole file.
  const key = `${account.id}/${randomId(16)}`, list = JSON.stringify(uses);
  await env.FILES.put(key, file);
  for (let tries = 0; tries < 5; tries++) {
    const [changed, missing] = await env.DB.batch<{ value?: unknown }>([
      row
        ? env.DB.prepare(`UPDATE projects SET name = ?, maps = ?, size = ?, uses = ?, revision = ?, file = ?, edited = ?
            WHERE account = ? AND id = ? AND deleted IS NULL AND revision = ? RETURNING id`)
          .bind(name, maps as number, file.length, list, revision, key, now, account.id, id, row.revision)
        : env.DB.prepare(`INSERT INTO projects (account, id, name, maps, size, uses, revision, file, edited)
            SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE (SELECT count(*) FROM projects WHERE account = ?1 AND deleted IS NULL) < ?10
            ON CONFLICT DO NOTHING RETURNING id`)
          .bind(account.id, id, name, maps as number, file.length, list, revision, key, now, planOf(account.plan).projects),
      lacking,
    ]);
    if (changed.results.length) {
      if (row) await discard(env.FILES, [row.file]);
      return stored(now, missing.results);
    }
    // Another save came first. If this one may follow it, an earlier one of the same window did: try once more.
    try {
      const isNew = !row;
      ({ row, done } = await judgeNow());
      if (!row && isNew) throw new Refusal('projects');
    } catch (e) {
      await discard(env.FILES, [key]);
      throw e;
    }
    if (done) {
      await discard(env.FILES, [key]);
      return done;
    }
  }
  await discard(env.FILES, [key]);
  throw new Error('a project that never rests');
};

/** A new name, or back from Recently deleted. */
export const onRequestPatch = async (c: My): Promise<Response> => {
  const { env, data: { account } } = c, id = idOf(c), { name, deleted } = await readJson(c.request), row = await mustHave(c, id);
  if (deleted === false) {
    if (row.deleted === null) return json({ revision: row.revision });
    await makeRoom(c, { project: true, bytes: 0 });
    const { results } = await env.DB.prepare(`UPDATE projects SET deleted = NULL WHERE account = ?1 AND id = ?2
      AND (SELECT count(*) FROM projects WHERE account = ?1 AND deleted IS NULL) < ?3 RETURNING id`).bind(account.id, id, planOf(account.plan).projects).all();
    if (!results.length) throw new Refusal('projects');
    return json({ revision: row.revision });
  }
  const clean = cleanName(name, '');
  if (!clean) throw new Refusal('bad');
  const revision = randomId(16);
  const { results } = await env.DB.prepare('UPDATE projects SET name = ?, revision = ? WHERE account = ? AND id = ? AND deleted IS NULL RETURNING id').bind(clean, revision, account.id, id).all();
  if (!results.length) throw new Refusal('deleted');
  return json({ revision });
};

/** Into Recently deleted; with `?forever` out of it, for good. */
export const onRequestDelete = async (c: My): Promise<Response> => {
  const { env, data: { account, now } } = c, id = idOf(c), row = await mustHave(c, id);
  if (!new URL(c.request.url).searchParams.has('forever')) {
    await env.DB.prepare('UPDATE projects SET deleted = ? WHERE account = ? AND id = ? AND deleted IS NULL').bind(now, account.id, id).run();
    return json({});
  }
  if (row.deleted === null) throw new Refusal('bad');
  const { results } = await env.DB.prepare('DELETE FROM projects WHERE account = ? AND id = ? AND deleted IS NOT NULL RETURNING file').bind(account.id, id).all<{ file: string }>();
  await discard(env.FILES, results.map((r) => r.file));
  return json({});
};
