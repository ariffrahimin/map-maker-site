import { Refusal, type My } from '../../../_lib/answers';
import { json } from '../../../_lib/pages';
import { pictureType } from '../../../_lib/pictures';
import { planOf } from '../../../_lib/plans';
import { randomId } from '../../../_lib/sessions';
import { discard, makeRoom, openFile } from '../../../_lib/space';

const MOST = 15_000_000, TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

function hashOf({ params }: My): string {
  const hash = String(params.hash);
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Refusal('not-found');
  return hash;
}

const rowOf = ({ env, data }: My, hash: string) =>
  env.DB.prepare('SELECT file, type FROM pictures WHERE account = ? AND hash = ?').bind(data.account.id, hash).first<{ file: string; type: keyof typeof TYPES }>();

/** One of the GM's own pictures. The browser may keep it, but asks each time whether it still may show it. */
export const onRequestGet = async (c: My): Promise<Response> => {
  const hash = hashOf(c), headers = new Headers({ 'Cache-Control': 'private, no-cache', ETag: `"${hash}"` });
  if (c.request.headers.get('If-None-Match') === `"${hash}"` && (await rowOf(c, hash))) return new Response(null, { status: 304, headers });
  const { row, body } = await openFile(c.env.FILES, () => rowOf(c, hash));
  headers.set('Content-Type', TYPES[row.type]);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Security-Policy', 'sandbox');
  return new Response(body, { headers });
};

/** Keeps a picture under its SHA-256, which the bucket checks. */
export const onRequestPut = async (c: My): Promise<Response> => {
  const { env, data: { account } } = c, hash = hashOf(c);
  if (Number(c.request.headers.get('Content-Length')) > MOST) throw new Refusal('large');
  if (await rowOf(c, hash)) return json({});
  const bytes = new Uint8Array(await c.request.arrayBuffer()), type = pictureType(bytes);
  if (bytes.length > MOST) throw new Refusal('large');
  if (!type) throw new Refusal('kind');
  await makeRoom(c, { bytes: bytes.length });
  const key = `${account.id}/${randomId(16)}`;
  try {
    await env.FILES.put(key, bytes, { sha256: hash });
  } catch (e) {
    if (e instanceof Error && /checksum|10037/.test(e.message)) throw new Refusal('bad');
    throw e;
  }
  const { results } = await env.DB.prepare(`INSERT INTO pictures (account, hash, size, type, file)
    SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT bytes FROM accounts WHERE id = ?1) + ?3 <= ?6 ON CONFLICT DO NOTHING RETURNING hash`)
    .bind(account.id, hash, bytes.length, type, key, planOf(account.plan).bytes).all();
  if (!results.length) {
    await discard(env.FILES, [key]);
    if (!(await rowOf(c, hash))) throw new Refusal('space');
  }
  return json({});
};
