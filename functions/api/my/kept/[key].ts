import { Refusal, type My } from '../../../_lib/answers';
import { json } from '../../../_lib/pages';
import { randomId } from '../../../_lib/sessions';
import { discard, makeRoom, openFile } from '../../../_lib/space';

const SETTINGS = 'settings.json', MOST = 10_000_000, MOST_SETTINGS = 100_000;

function keyOf({ params }: My): string {
  const key = String(params.key);
  if (key !== SETTINGS && !/^room-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.battlemap$/.test(key)) throw new Refusal('not-found');
  return key;
}

export const onRequestGet = async (c: My): Promise<Response> => {
  const key = keyOf(c), { row, body } = await openFile(c.env.FILES, () =>
    c.env.DB.prepare('SELECT file, revision FROM kept WHERE account = ? AND key = ?').bind(c.data.account.id, key).first<{ file: string; revision: string }>());
  return new Response(body, { headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Revision': row.revision } });
};

/** The last one written counts: a room is saved whole and rarely, by one person. */
export const onRequestPut = async (c: My): Promise<Response> => {
  const { env, data: { account, now } } = c, key = keyOf(c), most = key === SETTINGS ? MOST_SETTINGS : MOST;
  if (Number(c.request.headers.get('Content-Length')) > most) throw new Refusal('large');
  const bytes = new Uint8Array(await c.request.arrayBuffer());
  if (bytes.length > most) throw new Refusal('large');
  if (key !== SETTINGS) {
    const old = await env.DB.prepare('SELECT size FROM kept WHERE account = ? AND key = ?').bind(account.id, key).first<number>('size');
    await makeRoom(c, { bytes: bytes.length - (old ?? 0) });
  }
  const file = `${account.id}/${randomId(16)}`, revision = randomId(16);
  await env.FILES.put(file, bytes);
  const [before] = await env.DB.batch<{ file: string }>([
    env.DB.prepare('SELECT file FROM kept WHERE account = ? AND key = ?').bind(account.id, key),
    env.DB.prepare(`INSERT INTO kept (account, key, size, revision, file, edited) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT DO UPDATE SET size = ?3, revision = ?4, file = ?5, edited = ?6`).bind(account.id, key, bytes.length, revision, file, now),
  ]);
  await discard(env.FILES, before.results.map((r) => r.file));
  return json({ revision });
};

export const onRequestDelete = async (c: My): Promise<Response> => {
  const { results } = await c.env.DB.prepare('DELETE FROM kept WHERE account = ? AND key = ? RETURNING file').bind(c.data.account.id, keyOf(c)).all<{ file: string }>();
  await discard(c.env.FILES, results.map((r) => r.file));
  return json({});
};
